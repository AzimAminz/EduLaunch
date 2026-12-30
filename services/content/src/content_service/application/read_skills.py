"""Keeps the list of skills courses (SKM, DKM) current from JPK's own public list, and places each course in a field of
study with an AI. Nothing here is typed in by hand: a course JPK adds appears after the next reading, one it takes off
disappears, and an admin can correct a field the AI got wrong. The AI also says, once for each course and each
published diploma and certificate, which other fields it prepares for, so no student waits for it."""

from __future__ import annotations

import asyncio
import logging
import math
from datetime import UTC, datetime
from uuid import UUID

from ..domain.errors import DomainError
from ..domain.skills import division_of, programmes
from ..infrastructure.catalogue_client import CatalogueClient
from ..infrastructure.course_sorter import Course, CourseSorter
from ..infrastructure.local_models import ModelUnavailable
from ..infrastructure.myspike_client import PAGE_SIZE, MySpikeClient
from ..infrastructure.skills_repository import PostgresSkills
from .weekly_recheck import FIRST_CHECK_SECONDS, due

log = logging.getLogger(__name__)

# A list this much shorter than the last one is taken for a fault of the site, not for courses that closed.
SHRUNK = 0.7
# Rows can move between pages while the list is read; more missing than this and it is not the whole list.
WHOLE = 0.98
ABOUT_LENGTH = 400
# JPK's list is read once a week; a programme published meanwhile is looked at within the hour.
CHECK_EVERY_SECONDS = 3600


class ReadSkills:
    def __init__(self, skills: PostgresSkills, source: MySpikeClient, catalogue: CatalogueClient, sorter: CourseSorter) -> None:
        self._skills = skills
        self._source = source
        self._catalogue = catalogue
        self._sorter = sorter
        self._sorting = asyncio.Lock()

    def start(self, requested_by: UUID | None) -> UUID:
        run_id = self._skills.start(requested_by)
        if run_id is None:
            raise DomainError("run_in_progress", "The list is being read already")
        return run_id

    async def run(self, run_id: UUID) -> None:
        try:
            rows, ids, total, read = [], set(), 0, 0
            async for page in self._source.programmes():
                rows += page.rows
                ids |= set(page.ids)
                total, read = page.total, read + 1
                await asyncio.to_thread(self._skills.progress, run_id, read, math.ceil(total / PAGE_SIZE))
            if len(ids) < total * WHOLE:
                raise ValueError(f"only {len(ids)} of {total} rows were read")
            found = programmes(rows)
            before = await asyncio.to_thread(self._skills.count)
            if not found or len(found) < before * SHRUNK:
                raise ValueError(f"{len(found)} courses where there were {before}")
            await asyncio.to_thread(self._skills.finish, run_id, found)
        except Exception as err:  # keep the run's state honest whatever went wrong
            log.warning("MySPIKE could not be read", exc_info=True)
            await asyncio.to_thread(self._skills.fail, run_id, str(err) or type(err).__name__)
            return
        await self.sort()

    async def sort(self) -> int:
        """Places the courses that have no field yet; returns how many. Stops quietly when the AI is not running: the
        next check goes on from there."""
        if self._sorting.locked():
            return 0
        async with self._sorting:
            placed = 0
            try:
                known = await asyncio.to_thread(self._catalogue.course_fields)
                work = {f["key"]: f"{f['name']}: {f['work']}" for f in known["fields"]}
                waiting = await asyncio.to_thread(self._skills.unsorted)
                if any(not _divisions(c) for c in waiting):
                    await self._read_industries()
                    waiting = await asyncio.to_thread(self._skills.unsorted)
                courses = [
                    Course(
                        c["name"],
                        f"Industry: {'; '.join(c['industries'])}" if c["industries"] else "",
                        _fitting(_divisions(c), known["industries"], tuple(work)),
                    )
                    for c in waiting
                ]
                done = {*await asyncio.to_thread(self._skills.sorted_names), *(c.name for c in courses)}
                for c in await asyncio.to_thread(self._catalogue.college_courses):
                    if c["name"] not in done:
                        done.add(c["name"])
                        courses.append(Course(c["name"], f"About: {(c.get('note') or '')[:ABOUT_LENGTH]}", tuple(work)))
                for i in range(0, len(courses), self._sorter.together):
                    part = courses[i : i + self._sorter.together]
                    fields = await asyncio.to_thread(self._sorter.fields_of, part, work)
                    # Kept part by part, so an AI that stops half way has not worked for nothing.
                    for course, field in zip(part, fields, strict=True):
                        await asyncio.to_thread(self._skills.place, course.name, field, "ai")
                    placed += len(part)
            except ModelUnavailable as err:
                log.info("courses wait for the AI: %s", err)
            except Exception:
                log.exception("courses could not be placed in fields")
            await self._relate()
            return placed

    async def _relate(self) -> None:
        """Asks which other fields each course, diploma and certificate prepares for, once for each name."""
        try:
            known = await asyncio.to_thread(self._catalogue.course_fields)
            work = {f["key"]: f"{f['name']}: {f['work']}" for f in known["fields"]}
            done = {(r["kind"], r["name"]) for r in await asyncio.to_thread(self._skills.related)}
            about = await asyncio.to_thread(self._skills.industries_of)
            main = {n: f["field"] for n, f in (await asyncio.to_thread(self._skills.main_fields)).items()}
            programmes = {p["name"]: p["field"] for p in await asyncio.to_thread(self._catalogue.programme_fields)}
            waiting = [
                (kind, Course(name, "; ".join(about.get(name, [])) if kind == "course" else "", (field,)))
                for kind, names in (("programme", programmes), ("course", main))
                for name, field in names.items()
                if field in work and (kind, name) not in done
            ]
            for i in range(0, len(waiting), self._sorter.together):
                part = waiting[i : i + self._sorter.together]
                found = await asyncio.to_thread(self._sorter.related_to, [c for _, c in part], work)
                for (kind, course), fields in zip(part, found, strict=True):
                    if fields is not None:
                        await asyncio.to_thread(self._skills.relate, kind, course.name, fields, "ai")
        except ModelUnavailable as err:
            log.info("related fields wait for the AI: %s", err)
        except Exception:
            log.exception("related fields could not be worked out")

    async def _read_industries(self) -> None:
        """Older standards do not carry their industry in the code; JPK's list of standards says it."""
        try:
            async for page in self._source.industries():
                await asyncio.to_thread(self._skills.save_industries, page.rows)
        except Exception:  # the codes that carry it still do, and the others are placed by name alone
            log.warning("the industries of the standards could not be read", exc_info=True)

    async def forever(self) -> None:
        await asyncio.sleep(FIRST_CHECK_SECONDS)
        while True:
            try:
                if due(await asyncio.to_thread(self._skills.latest), datetime.now(UTC)):
                    await self.run(self.start(None))
                else:
                    await self.sort()
            except DomainError:
                pass  # an admin started one meanwhile
            except Exception:  # the next round tries again
                log.exception("weekly reading of MySPIKE failed")
            await asyncio.sleep(CHECK_EVERY_SECONDS)


def _divisions(course: dict) -> list[str]:
    return course["divisions"] or sorted({d for c in course["codes"] if (d := division_of(c))})


def _fitting(divisions: list[str], industries: dict[str, list[str]], every: tuple[str, ...]) -> tuple[str, ...]:
    """The fields the course's industry can belong to; every field when the industry is not known."""
    if not divisions or any(d not in industries for d in divisions):
        return every
    keys = {k for d in divisions for k in industries[d]}
    return tuple(k for k in every if k in keys)
