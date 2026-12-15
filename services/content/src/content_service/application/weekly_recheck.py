"""Weekly re-check of every institution on ePanduan (off unless EPANDUAN_WEEKLY_RECHECK=true).

Runs one institution at a time, with the same polite delay as a run an admin starts. It only refreshes the
"programmes found" list: what is new or changed shows on the admin home page, and nothing is accepted, published or
archived by itself.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime, timedelta

from ..domain.errors import DomainError

log = logging.getLogger(__name__)

RECHECK_AFTER = timedelta(days=7)
# A reading that failed (the site was down, or listed nothing) is tried again sooner.
RETRY_AFTER = timedelta(days=1)
CHECK_EVERY_SECONDS = 6 * 3600
# The first look waits, so restarting the service several times does not start readings that are cut off.
FIRST_CHECK_SECONDS = 120
# Codes shared by many colleges: an admin picks each college's programmes by hand, so reading them weekly helps nobody.
SHARED_CODES = {"FB", "FC", "OP"}


def due(latest: dict | None, now: datetime) -> bool:
    """Never read, or last read a week ago (a day ago when that failed), and not being read now."""
    if latest is None:
        return True
    if latest.get("status") == "running":
        return False
    started = datetime.fromisoformat(latest["startedAt"])
    return now - started >= (RETRY_AFTER if latest.get("status") == "failed" else RECHECK_AFTER)


class WeeklyRecheck:
    def __init__(self, catalogue, runs, find_programmes) -> None:
        self._catalogue = catalogue
        self._runs = runs
        self._find = find_programmes

    async def once(self, now: datetime | None = None) -> list[str]:
        """Reads every institution that is due; returns their codes."""
        now = now or datetime.now(UTC)
        codes = await asyncio.to_thread(self._catalogue.epanduan_codes)
        done: list[str] = []
        for code in codes:
            if code in SHARED_CODES or not due(self._runs.latest(code), now):
                continue
            try:
                run_id = self._find.start(code, None)
            except DomainError:
                continue  # an admin started one meanwhile
            await self._find.run(run_id, code)
            done.append(code)
        return done

    async def forever(self) -> None:
        await asyncio.sleep(FIRST_CHECK_SECONDS)
        while True:
            try:
                read = await self.once()
                if read:
                    log.info("weekly ePanduan re-check read %s", ", ".join(read))
            except Exception:  # the next round tries again
                log.exception("weekly ePanduan re-check failed")
            await asyncio.sleep(CHECK_EVERY_SECONDS)
