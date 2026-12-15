import asyncio
from datetime import UTC, datetime, timedelta

from content_service.application.weekly_recheck import WeeklyRecheck, due
from content_service.domain.errors import DomainError

NOW = datetime(2026, 12, 13, tzinfo=UTC)


def run(started: datetime, status: str = "done") -> dict:
    return {"status": status, "startedAt": started.isoformat()}


def test_due_after_a_week_and_never_while_running():
    assert due(None, NOW)
    assert due(run(NOW - timedelta(days=7)), NOW)
    assert not due(run(NOW - timedelta(days=6)), NOW)
    assert not due(run(NOW - timedelta(days=30), "running"), NOW)
    assert due(run(NOW - timedelta(days=1), "failed"), NOW)  # tried again the next day
    assert not due(run(NOW - timedelta(hours=20), "failed"), NOW)


class Catalogue:
    def epanduan_codes(self):
        return ["FB", "UK", "UM", "UT"]  # FB is shared by every polytechnic: never read weekly


class Runs:
    def latest(self, code):
        return {"UK": run(NOW - timedelta(days=1)), "UM": None, "UT": run(NOW - timedelta(days=9))}[code]


class Find:
    def __init__(self):
        self.read = []

    def start(self, code, requested_by):
        if code == "UT":
            raise DomainError("run_in_progress", "busy")
        return code

    async def run(self, run_id, code):
        self.read.append(code)


def test_once_reads_only_due_institutions_one_by_one():
    find = Find()
    done = asyncio.run(WeeklyRecheck(Catalogue(), Runs(), find).once(NOW))
    assert done == ["UM"] and find.read == ["UM"]
