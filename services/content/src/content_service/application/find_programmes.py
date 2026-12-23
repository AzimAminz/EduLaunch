"""Find one institution's programmes on ePanduan and keep what was found, to become drafts."""

from __future__ import annotations

import logging
import re
from datetime import UTC, datetime, timedelta
from uuid import UUID

from ..domain.epanduan import CATEGORIES_TO_READ, CATEGORY_ROUTES, FoundProgramme, keep_closed_categories
from ..domain.errors import DomainError
from ..domain.ports import EpanduanRuns, EpanduanSource
from ..infrastructure.epanduan_parser import PAGE_SIZE, PageIncomplete, PageLayoutChanged, parse_listing

log = logging.getLogger(__name__)

INSTITUTION_CODE = re.compile(r"^[A-Z]{2}$")
# Syarat Khas changes once an intake at most, so a panel read this recently is not read again.
READ_AGAIN_AFTER = timedelta(days=30)


class FindInstitutionProgrammes:
    def __init__(self, runs: EpanduanRuns, source: EpanduanSource) -> None:
        self._runs = runs
        self._source = source

    def start(self, institution_code: str, requested_by: UUID | None) -> UUID:
        """Registers the run; `run` then does the slow reading (in the background)."""
        code = institution_code.strip().upper()
        if not INSTITUTION_CODE.match(code):
            raise DomainError("invalid_code", "An ePanduan institution code has two letters, for example UC")
        run_id = self._runs.start(code, requested_by)
        if run_id is None:
            raise DomainError("run_in_progress", "This institution is already being read; wait for it to finish")
        return run_id

    async def run(self, run_id: UUID, institution_code: str) -> None:
        pages: dict[tuple[str, str], dict[int, list[FoundProgramme]]] = {}
        totals: dict[tuple[str, str], int] = {}
        count = 0
        try:
            self._runs.progress(run_id, 0, ":".join(CATEGORIES_TO_READ[0]))
            async for jenprog, category, page_no, url, html in self._source.listings(institution_code, list(CATEGORIES_TO_READ)):
                page = parse_listing(html, jenprog, category, url, page=page_no)
                count += 1
                key = (jenprog, category)
                totals[key] = page.total
                # The filter should only return this institution; anything else is ignored, not stored.
                pages.setdefault(key, {})[page_no] = [p for p in page.programmes if p.institution_code == institution_code]
                # Categories are read side by side; the first one still open says how far the reading is.
                current = next((c for c in CATEGORIES_TO_READ if not _all_read(pages.get(c), totals.get(c))), CATEGORIES_TO_READ[-1])
                self._runs.progress(run_id, count, ":".join(current))
            found: dict[str, FoundProgramme] = {}
            for key in CATEGORIES_TO_READ:
                for _, programmes in sorted(pages.get(key, {}).items()):
                    for programme in programmes:
                        if programme.code in found:
                            found[programme.code].merge(programme)
                        else:
                            found[programme.code] = programme
            if not found:
                raise NothingListed("ePanduan lists no programme of this institution now")
            previous = self._runs.last_found(institution_code)
            before = {(c["jenprog"], c["category"]) for p in previous for c in p.get("categories", [])}
            closed = {key for key in CATEGORIES_TO_READ if key in before and not totals.get(key) and not await self._source.is_open(*key)}
            keep_closed_categories(found, previous, closed)
        except Exception as err:  # noqa: BLE001 - any failure ends the run and nothing is saved
            log.warning("ePanduan run %s for %s failed after %s pages: %s", run_id, institution_code, count, err)
            self._runs.fail(run_id, _reason(err), count)
            return
        self._runs.finish(run_id, sorted(found.values(), key=lambda p: p.code), count)


class NothingListed(Exception):
    """The lists opened but hold nothing for this institution: a wrong code, or ePanduan is closed between intakes."""


def _all_read(read: dict[int, list[FoundProgramme]] | None, total: int | None) -> bool:
    return read is not None and total is not None and len(read) >= max(1, -(-total // PAGE_SIZE))


def _reason(err: Exception) -> str:
    if isinstance(err, PageLayoutChanged):
        return f"layout_changed: {err}"
    if isinstance(err, NothingListed):
        return f"empty: {err}"
    if isinstance(err, PageIncomplete):
        return f"unavailable: incomplete page ({err})"
    name = err.__class__.__name__
    return f"unavailable: {err}" if name == "EpanduanUnavailable" else f"error: {name}"


class ReadSpecialRequirements:
    """Reads Syarat Khas for accepted programmes, for every category each one is listed under that has an EduLaunch
    route. Panels read in the last month, ones already being read, and ones of a category no route uses (STAM, for
    now) are left out: they would never become a requirement, and each one is a request to ePanduan."""

    def __init__(self, runs: EpanduanRuns, source: EpanduanSource) -> None:
        self._runs = runs
        self._source = source
        self._reading: set[tuple[str, str]] = set()

    def start(self, institution_code: str, codes: list[str]) -> list[tuple[str, str, str]]:
        code = institution_code.strip().upper()
        if not INSTITUTION_CODE.match(code):
            raise DomainError("invalid_code", "An ePanduan institution code has two letters, for example UC")
        wanted = sorted({c.strip().upper() for c in codes if c.strip().upper().startswith(code)})[:200]
        found = self._runs.found(code, wanted)
        if not found:
            raise DomainError("nothing_to_read", "None of these programmes is in the latest ePanduan run")
        items = [(c["jenprog"], c["category"], f["code"]) for f in found for c in f.get("categories", []) if CATEGORY_ROUTES.get((c["jenprog"], c["category"]))]
        recent = datetime.now(UTC) - READ_AGAIN_AFTER
        fresh = {
            (r["code"], r["category"])
            for r in self._runs.special(wanted)
            if r["status"] == "done" and r["readAt"] and datetime.fromisoformat(r["readAt"]) > recent
        }
        items = [i for i in items if (i[2], i[1]) not in fresh and (i[1], i[2]) not in self._reading]
        self._runs.request_special(items)
        return items

    async def resume(self) -> None:
        """Goes on with what a restart cut off."""
        items = self._runs.recover()
        if items:
            log.info("Reading %s Syarat Khas panels left from before the restart", len(items))
            await self.run(items)

    async def run(self, items: list[tuple[str, str, str]]) -> None:
        done: set[tuple[str, str]] = set()
        by_key = {(category, code): (jenprog, category, code) for jenprog, category, code in items}
        self._reading |= by_key.keys()
        try:
            async for category, code, text, error in self._source.special_requirements(items):
                if error:
                    self._runs.fail_special([by_key[(category, code)]], error)
                else:
                    self._runs.save_special(code, category, text)
                done.add((category, code))
        except Exception as err:  # noqa: BLE001 - what was read is kept; the rest is marked failed
            log.warning("Reading Syarat Khas stopped after %s of %s: %s", len(done), len(items), err)
            self._runs.fail_special([i for i in items if (i[1], i[2]) not in done], _reason(err))
        finally:
            self._reading -= by_key.keys()
