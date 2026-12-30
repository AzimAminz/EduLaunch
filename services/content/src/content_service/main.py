from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from psycopg_pool import ConnectionPool

from .api.routes import router
from .application.ask import AskQuestion, BuildKnowledge
from .application.find_programmes import FindInstitutionProgrammes, ReadSpecialRequirements
from .application.read_prospectus import ReadProspectus
from .application.read_skills import ReadSkills
from .application.weekly_recheck import WeeklyRecheck
from .config import get_settings
from .domain.errors import DomainError
from .infrastructure.catalogue_client import CatalogueClient
from .infrastructure.course_sorter import CourseSorter
from .infrastructure.epanduan_client import HttpEpanduanSource
from .infrastructure.epanduan_repository import PostgresEpanduanRuns
from .infrastructure.knowledge_repository import PostgresKnowledge
from .infrastructure.local_models import LocalModels
from .infrastructure.myspike_client import MySpikeClient
from .infrastructure.prospectus_repository import PostgresProspectusRuns
from .infrastructure.skills_repository import PostgresSkills
from .infrastructure.slip_reader import SlipReader


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    pool = ConnectionPool(settings.database_url, min_size=1, max_size=5, open=True)
    app.state.epanduan_runs = PostgresEpanduanRuns(pool)
    epanduan = HttpEpanduanSource(
        settings.epanduan_base_url, settings.crawler_user_agent, settings.epanduan_delay_seconds, readers=settings.epanduan_readers
    )
    app.state.find_programmes = FindInstitutionProgrammes(app.state.epanduan_runs, epanduan)
    app.state.read_requirements = ReadSpecialRequirements(app.state.epanduan_runs, epanduan)
    resumed = asyncio.create_task(app.state.read_requirements.resume())
    app.state.slip_reader = SlipReader()
    catalogue = CatalogueClient(settings.catalogue_url, settings.internal_token)
    recheck = None
    if settings.epanduan_weekly_recheck:
        weekly = WeeklyRecheck(catalogue, app.state.epanduan_runs, app.state.find_programmes)
        recheck = asyncio.create_task(weekly.forever())
    knowledge = PostgresKnowledge(pool)
    models = LocalModels(settings.llm_url, settings.embedding_url)
    app.state.knowledge = knowledge
    app.state.build_knowledge = BuildKnowledge(
        catalogue, models, knowledge
    )
    app.state.ask = AskQuestion(models, knowledge)
    app.state.prospectus_runs = PostgresProspectusRuns(pool)
    app.state.read_prospectus = ReadProspectus(app.state.prospectus_runs, models)
    app.state.catalogue = catalogue
    app.state.skills = PostgresSkills(pool)
    app.state.skills.clear_stopped()
    sorter = CourseSorter(settings.sorting_url or f"{settings.llm_url.rstrip('/')}/v1", settings.sorting_key, settings.sorting_model)
    app.state.read_skills = ReadSkills(
        app.state.skills, MySpikeClient(settings.myspike_base_url, settings.crawler_user_agent), catalogue, sorter
    )
    skills = asyncio.create_task(app.state.read_skills.forever()) if settings.myspike_weekly_recheck else None
    yield
    resumed.cancel()
    if skills:
        skills.cancel()
    if recheck:
        recheck.cancel()
    pool.close()


app = FastAPI(title="EduLaunch content service", lifespan=lifespan, docs_url=None, redoc_url=None)
app.include_router(router)


@app.exception_handler(DomainError)
async def domain_error(_: Request, exc: DomainError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"code": exc.code, "message": str(exc)})


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "time": datetime.now(UTC).isoformat()}
