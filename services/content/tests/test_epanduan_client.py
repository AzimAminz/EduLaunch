import asyncio
import re
from pathlib import Path

import httpx
import pytest

from content_service.infrastructure import epanduan_client
from content_service.infrastructure.epanduan_client import EpanduanUnavailable, HttpEpanduanSource

PAGE = (Path(__file__).parent / "fixtures" / "epanduan_stpm_S_UC_page1.html").read_text()
PAGE = re.sub(r"<input[^>]*(carianIPTA|_token)[^>]*>", "", PAGE)  # the stand-in writes its own search form


class Site:
    """A stand-in for ePanduan: the ticked institution is kept per session, as on the real site."""

    def __init__(self, total=2, broken=(), forgets=False):
        self.total = total
        self.broken = set(broken)
        self.forgets = forgets
        self.requests = []
        self.busy = 0
        self.most = 0
        self.sessions = {}

    async def __call__(self, request):
        self.busy += 1
        self.most = max(self.most, self.busy)
        await asyncio.sleep(0.002)
        self.busy -= 1
        path = request.url.path.removeprefix("/ProgramPengajian/")
        self.requests.append((request.method, path, str(request.url.query, "ascii")))
        if path in self.broken:
            return httpx.Response(503)
        if path.startswith("modalSyarat"):
            return httpx.Response(200, text=f"<ul><li>Syarat {path.split('/')[-1]}</li></ul>")
        session = request.headers.get("cookie") or f"s={len(self.sessions) + 1}"
        self.sessions.setdefault(session, None)
        if request.method == "POST":
            self.sessions[session] = dict(httpx.QueryParams(request.content.decode()))["carianIPTA[]"]
        chosen = self.sessions[session]
        if self.forgets and request.method == "GET":
            chosen = self.sessions[session] = None
        boxes = "".join(
            f'<input type="checkbox" name="carianIPTA[]" value="{c}"{" checked" if c == chosen else ""}>' for c in ("UM", "UC")
        )
        html = f'<input type="hidden" name="_token" value="tok">{boxes}' + PAGE.replace("daripada 33 carian", f"daripada {self.total} carian")
        return httpx.Response(200, text=html, headers={"set-cookie": session})

    def source(self, readers=3):
        return HttpEpanduanSource("https://site", "test", 0, readers=readers, transport=httpx.MockTransport(self), panel_delay_seconds=0)


CATEGORIES = [("spm", c) for c in "ABCDEFG"]


async def collect(items):
    return [i async for i in items]


@pytest.fixture(autouse=True)
def no_waits(monkeypatch):
    monkeypatch.setattr(epanduan_client, "RETRY_WAITS", (0, 0))


def test_every_category_is_read_and_the_institution_is_ticked_once_per_reader():
    site = Site()
    pages = asyncio.run(collect(site.source().listings("UC", CATEGORIES)))
    assert sorted(p[:3] for p in pages) == [("spm", c, 1) for c in "ABCDEFG"]
    assert sum(r[0] == "POST" for r in site.requests) == 3
    assert len(site.requests) == len(CATEGORIES) + 3
    assert site.most <= 3


def test_the_filter_is_set_again_when_the_session_forgot_it():
    site = Site(forgets=True)
    asyncio.run(collect(site.source(readers=1).listings("UC", CATEGORIES[:3])))
    assert sum(r[0] == "POST" for r in site.requests) == 3


def test_one_failing_category_stops_the_whole_reading():
    site = Site(broken={"kategoriCalon/C"})
    with pytest.raises(EpanduanUnavailable):
        asyncio.run(collect(site.source().listings("UC", CATEGORIES)))


def test_two_readings_at_once_share_the_readers():
    site = Site()

    async def both():
        source = site.source()
        await asyncio.gather(collect(source.listings("UC", CATEGORIES)), collect(source.listings("UM", CATEGORIES)))

    asyncio.run(both())
    assert site.most <= 3


def test_panels_are_shared_out_and_one_failure_is_reported_alone():
    codes = [f"UC{n:07}" for n in range(60)]
    site = Site(broken={f"modalSyarat/S/{codes[4]}"})
    read = asyncio.run(collect(site.source().special_requirements([("stpm", "S", c) for c in codes])))
    assert sorted(r[1] for r in read) == codes
    assert [r[1] for r in read if r[3]] == [codes[4]]
    assert sum("kategoriCalon" in r[1] for r in site.requests) == 3  # 60 panels in turns of 25
