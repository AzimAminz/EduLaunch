from __future__ import annotations

import contextlib
import hmac
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, Query, Request
from pydantic import BaseModel, Field

from ..config import Settings, get_settings

router = APIRouter()


def require_student(
    settings: Annotated[Settings, Depends(get_settings)],
    x_internal_token: Annotated[str, Header()] = "",
    x_user_role: Annotated[str, Header()] = "",
    x_user_id: Annotated[str, Header()] = "",
) -> str:
    """Through the gateway, as a signed-in student; returns their account id."""
    if not hmac.compare_digest(x_internal_token, settings.internal_token):
        raise HTTPException(401, detail={"code": "unauthorized", "message": "Requests must come through the gateway"})
    if x_user_role != "student" or not x_user_id:
        raise HTTPException(403, detail={"code": "forbidden", "message": "Students only"})
    return x_user_id


def require_admin(
    settings: Annotated[Settings, Depends(get_settings)],
    x_internal_token: Annotated[str, Header()] = "",
    x_user_role: Annotated[str, Header()] = "",
) -> None:
    """Same contract as the Node services: only the gateway can call us, and these routes are admin-only."""
    if not hmac.compare_digest(x_internal_token, settings.internal_token):
        raise HTTPException(401, detail={"code": "unauthorized", "message": "Requests must come through the gateway"})
    if x_user_role != "admin":
        raise HTTPException(403, detail={"code": "forbidden", "message": "Admins only"})


class EpanduanRunRequest(BaseModel):
    institution_code: str = Field(alias="institutionCode", min_length=2, max_length=2)


@router.post("/epanduan/runs", status_code=202, dependencies=[Depends(require_admin)])
def start_epanduan_run(
    body: EpanduanRunRequest,
    request: Request,
    background: BackgroundTasks,
    x_user_id: Annotated[str, Header()] = "",
) -> dict:
    """Starts reading one institution's programmes from ePanduan; it takes a minute or two, so the answer comes at
    once and the page asks for the result with GET /epanduan/runs/latest."""
    use_case = request.app.state.find_programmes
    try:
        requested_by = UUID(x_user_id) if x_user_id else None
    except ValueError:
        requested_by = None
    code = body.institution_code.upper()
    run_id = use_case.start(code, requested_by)
    background.add_task(use_case.run, run_id, code)
    return {"id": str(run_id), "status": "running"}


@router.get("/epanduan/runs/latest", dependencies=[Depends(require_admin)])
def latest_epanduan_run(
    request: Request, institution_code: Annotated[str, Query(alias="institutionCode", pattern="^[A-Za-z]{2}$")]
) -> dict:
    return {"run": request.app.state.epanduan_runs.latest(institution_code.upper())}


@router.get("/epanduan/progress", dependencies=[Depends(require_admin)])
def epanduan_progress(
    request: Request,
    institution_code: Annotated[str, Query(alias="institutionCode", pattern="^[A-Za-z]{2}$")],
    codes: Annotated[str, Query(max_length=2400)] = "",
) -> dict:
    """A few numbers for the Import tab to show while reading, instead of reading the whole run again."""
    wanted = [c.strip().upper() for c in codes.split(",") if c.strip()][:200]
    return request.app.state.epanduan_runs.how_far(institution_code.upper(), wanted)


@router.get("/epanduan/seen", dependencies=[Depends(require_admin)])
def seen_updates(request: Request) -> dict[str, list[str]]:
    """ePanduan updates the admin has already seen on the home page, by institution code."""
    return request.app.state.epanduan_runs.seen()


class SeenRequest(BaseModel):
    institution_code: str = Field(alias="institutionCode", pattern="^[A-Z]{2}$")
    keys: list[Annotated[str, Field(max_length=80)]] = Field(max_length=2000)


@router.put("/epanduan/seen", status_code=204, dependencies=[Depends(require_admin)])
def mark_updates_seen(body: SeenRequest, request: Request) -> None:
    request.app.state.epanduan_runs.mark_seen(body.institution_code, body.keys)


class SpecialRequirementsRequest(BaseModel):
    institution_code: str = Field(alias="institutionCode", min_length=2, max_length=2)
    codes: list[str] = Field(min_length=1, max_length=200)


@router.post("/epanduan/requirements", status_code=202, dependencies=[Depends(require_admin)])
def read_special_requirements(body: SpecialRequirementsRequest, request: Request, background: BackgroundTasks) -> dict:
    """Reads Syarat Khas for accepted programmes (every category each one is listed under), in the background."""
    use_case = request.app.state.read_requirements
    items = use_case.start(body.institution_code, body.codes)
    background.add_task(use_case.run, items)
    return {"pending": len(items)}


@router.get("/epanduan/requirements", dependencies=[Depends(require_admin)])
def special_requirements(request: Request, codes: Annotated[str, Query(max_length=2400)]) -> list[dict]:
    wanted = [c.strip().upper() for c in codes.split(",") if c.strip()][:200]
    return request.app.state.epanduan_runs.special(wanted)


@router.get("/epanduan/found", dependencies=[Depends(require_admin)])
def found_programmes(request: Request, codes: Annotated[str, Query(max_length=2400)]) -> list[dict]:
    """These programmes as the newest finished run of their institution found them (the code's first two letters)."""
    wanted = [c.strip().upper() for c in codes.split(",") if c.strip()][:200]
    by_institution: dict[str, list[str]] = {}
    for code in wanted:
        by_institution.setdefault(code[:2], []).append(code)
    runs = request.app.state.epanduan_runs
    return [found for prefix, group in by_institution.items() for found in runs.found(prefix, group)]


# --- Prospectus PDFs ----------------------------------------------------------------------------------------------


class ProspectusRequest(BaseModel):
    institution_id: UUID = Field(alias="institutionId")
    file_name: str = Field(alias="fileName", min_length=1, max_length=200)
    source_url: str | None = Field(default=None, alias="sourceUrl", max_length=500, pattern=r"^https://")
    data: str = Field(description="The PDF, base64-encoded", max_length=28 * 1024 * 1024)


@router.post("/prospectus/runs", status_code=202, dependencies=[Depends(require_admin)])
def start_prospectus_run(
    body: ProspectusRequest, request: Request, background: BackgroundTasks, x_user_id: Annotated[str, Header()] = ""
) -> dict:
    """Reads a prospectus in the background (the local model reads each page that names a programme level)."""
    import base64
    import binascii

    try:
        data = base64.b64decode(body.data, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, detail={"code": "not_pdf", "message": "The file could not be decoded"}) from None
    try:
        requested_by = UUID(x_user_id) if x_user_id else None
    except ValueError:
        requested_by = None
    use_case = request.app.state.read_prospectus
    run_id, pages = use_case.start(body.institution_id, body.file_name, data, body.source_url, requested_by)
    background.add_task(use_case.run, run_id, pages)
    return {"id": str(run_id), "status": "running", "pages": len(pages)}


@router.get("/prospectus/runs/latest", dependencies=[Depends(require_admin)])
def latest_prospectus_run(request: Request, institution_id: Annotated[UUID, Query(alias="institutionId")]) -> dict:
    return {"run": request.app.state.prospectus_runs.latest(institution_id)}


# --- Result slips -------------------------------------------------------------------------------------------------

MAX_SLIP_BYTES = 8 * 1024 * 1024
SLIP_LIMIT = (10, 600)  # readings per student per 10 minutes
_slip_calls: dict[str, list[float]] = {}


class SlipRequest(BaseModel):
    mime: str = Field(max_length=40)
    data: str = Field(description="The file, base64-encoded", max_length=12 * 1024 * 1024)


@router.post("/slips/read")
def read_slip(body: SlipRequest, request: Request, student: Annotated[str, Depends(require_student)]) -> dict:
    """Reads a result slip into rows (code, name, grade, confidence) for the student to check. The file stays in
    memory for this request only: it is not stored or logged."""
    import base64
    import binascii
    import time

    now = time.monotonic()
    recent = [t for t in _slip_calls.get(student, []) if now - t < SLIP_LIMIT[1]]
    if len(recent) >= SLIP_LIMIT[0]:
        raise HTTPException(
            429, detail={"code": "too_many_readings", "message": "Too many slips read; try again in a few minutes"}
        )
    _slip_calls[student] = [*recent, now]
    try:
        data = base64.b64decode(body.data, validate=True)
    except (binascii.Error, ValueError) as err:
        raise HTTPException(400, detail={"code": "invalid_file", "message": "The file could not be read"}) from err
    if len(data) > MAX_SLIP_BYTES:
        raise HTTPException(413, detail={"code": "file_too_large", "message": "The file is larger than 8 MB"})
    reading = request.app.state.slip_reader.read(data, body.mime)
    return {
        "source": reading.source,
        "examYear": reading.exam_year,
        "rows": [{"code": r.code, "name": r.name, "grade": r.grade, "confidence": r.confidence} for r in reading.rows],
    }


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=400)
    lang: str = Field(default="ms", pattern="^(ms|en)$")
    # The student's earlier questions in this chat (not the answers), newest last, for follow-ups.
    earlier: list[Annotated[str, Field(max_length=400)]] = Field(default_factory=list, max_length=3)


@router.post("/ask")
def ask(body: AskRequest, request: Request, account_id: Annotated[str, Depends(require_student)]) -> dict:
    """Answers from published programmes and careers only, citing them. The account id is used for the rate limit and
    is never logged with the question or sent to the model."""
    return request.app.state.ask.execute(account_id, body.question, body.lang, body.earlier)


def _rebuild(use_case) -> None:
    # Failures are logged and recorded in knowledge_build by the use case; a second rebuild while one runs is skipped.
    with contextlib.suppress(Exception):
        use_case.run()


@router.post("/knowledge/rebuild", status_code=202, dependencies=[Depends(require_admin)])
def rebuild_knowledge(request: Request, background: BackgroundTasks) -> dict:
    """Reads the published catalogue again for Ask AI; takes under a minute, answered at once."""
    background.add_task(_rebuild, request.app.state.build_knowledge)
    return {"status": "started"}


@router.get("/knowledge/status", dependencies=[Depends(require_admin)])
def knowledge_status(request: Request) -> dict:
    return {"build": request.app.state.knowledge.latest_build()}


# --- Skills courses (SKM, DKM) from JPK's list ---------------------------------------------------------------------


def require_service(
    settings: Annotated[Settings, Depends(get_settings)], x_internal_token: Annotated[str, Header()] = ""
) -> None:
    """Another of our services; the gateway does not route /internal."""
    if not hmac.compare_digest(x_internal_token, settings.internal_token):
        raise HTTPException(401, detail={"code": "unauthorized", "message": "Internal token needed"})


@router.get("/internal/skills", dependencies=[Depends(require_service)])
def skills_courses(request: Request) -> dict:
    """The skills courses offered now with their field of study, and the field of each Kolej Vokasional course."""
    skills = request.app.state.skills
    courses = skills.courses()
    offered = {c["name"] for c in courses}
    return {
        "readAt": skills.read_at(),
        "courses": [{k: c[k] for k in ("name", "level", "centres", "field")} for c in courses],
        "colleges": [{"name": n, "field": f["field"]} for n, f in skills.main_fields().items() if n not in offered],
        "related": [{k: r[k] for k in ("kind", "name", "fields")} for r in skills.related() if r["fields"]],
    }


@router.get("/skills", dependencies=[Depends(require_admin)])
def skills_for_admin(request: Request) -> dict:
    skills = request.app.state.skills
    by_name: dict[str, dict] = {}
    for c in skills.courses():
        row = by_name.setdefault(c["name"], {"name": c["name"], "levels": [], "centres": 0, "field": c["field"], "method": c["method"]})
        row["levels"].append(c["level"])
        row["centres"] = max(row["centres"], c["centres"])
    for name, f in skills.main_fields().items():
        # Kept for a course JPK no longer lists, or a Kolej Vokasional course: the page tells them apart.
        by_name.setdefault(name, {"name": name, "levels": [], "centres": 0, "field": f["field"], "method": f["method"]})
    rows = [{"kind": "course", **c} for c in by_name.values()]
    # A diploma or certificate takes its field from its NEC code; only its related fields are kept here.
    rows += [
        {"kind": "programme", "name": p["name"], "levels": [], "centres": 0, "field": p["field"], "method": None}
        for p in request.app.state.catalogue.programme_fields()
    ]
    related = {(r["kind"], r["name"]): r for r in skills.related()}
    for row in rows:
        r = related.get((row["kind"], row["name"]))
        row["related"], row["relatedMethod"] = (r["fields"], r["method"]) if r else ([], None)
    return {"run": skills.latest(), "readAt": skills.read_at(), "courses": rows}


@router.post("/skills/runs", status_code=202, dependencies=[Depends(require_admin)])
def start_skills_run(request: Request, background: BackgroundTasks, x_user_id: Annotated[str, Header()] = "") -> dict:
    """Reads JPK's list again; it takes about ten minutes, so the answer comes at once."""
    use_case = request.app.state.read_skills
    try:
        requested_by = UUID(x_user_id) if x_user_id else None
    except ValueError:
        requested_by = None
    run_id = use_case.start(requested_by)
    background.add_task(use_case.run, run_id)
    return {"id": str(run_id), "status": "running"}


class CourseFieldRequest(BaseModel):
    name: str = Field(min_length=1, max_length=300)
    field: str | None = Field(default=None, max_length=60, pattern="^[a-z_]+$")


@router.put("/skills/field", status_code=204, dependencies=[Depends(require_admin)])
def place_course(body: CourseFieldRequest, request: Request) -> None:
    """An admin says which field a course belongs to (null: none of them); the AI does not change it again."""
    request.app.state.skills.place(body.name, body.field, "admin")


class RelatedFieldsRequest(BaseModel):
    kind: Literal["programme", "course"]
    name: str = Field(min_length=1, max_length=300)
    fields: list[Annotated[str, Field(max_length=60, pattern="^[a-z_]+$")]] = Field(max_length=8)


@router.put("/skills/related", status_code=204, dependencies=[Depends(require_admin)])
def relate_course(body: RelatedFieldsRequest, request: Request) -> None:
    """An admin says which other fields it prepares for; the AI does not change it again."""
    request.app.state.skills.relate(body.kind, body.name, list(dict.fromkeys(body.fields)), "admin")
