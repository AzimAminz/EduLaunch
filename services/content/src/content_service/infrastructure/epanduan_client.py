"""Reads ePanduan the way a visitor does: open a category page, tick one institution in the search form, press Cari,
then open the other categories and their pages with that filter kept in the session. A few readers work side by side,
each waiting between its own requests, with an honest user agent, longer waits when the site is slow, and no way
around logins, CAPTCHAs or limits."""

from __future__ import annotations

import asyncio
import math
import re
from collections.abc import AsyncIterator, Awaitable, Callable

import httpx

from ..domain.ports import EpanduanSource, ListingHtml
from .epanduan_parser import PageIncomplete, PageLayoutChanged, parse_listing, requirement_text, result_count

_TOKEN = re.compile(r'name="_token"\s+value="([^"]+)"')
# A ceiling on pages per category and institution, so a wrong filter can never walk the whole site.
MAX_PAGES = 60
PAGE_SIZE = 10
# Requirement panels are small (about 6 KB), so they are read a little faster than list pages (3-9 MB).
REQUIREMENT_DELAY_SECONDS = 2.0
# A slow answer is tried again after these waits (seconds) before that one panel is given up.
RETRY_WAITS = (10.0, 30.0)


class EpanduanUnavailable(Exception):
    """The site answered with an error or did not answer; the run stops."""


# Panels one reader takes at a time, so the readers share a large category between them.
PANELS_PER_TURN = 25


class HttpEpanduanSource(EpanduanSource):
    def __init__(
        self,
        base_url: str,
        user_agent: str,
        delay_seconds: float = 4.0,
        timeout_seconds: float = 60.0,
        readers: int = 3,
        transport: httpx.AsyncBaseTransport | None = None,
        panel_delay_seconds: float = REQUIREMENT_DELAY_SECONDS,
    ) -> None:
        self._base = base_url.rstrip("/")
        self._user_agent = user_agent
        self._delay = delay_seconds
        self._panel_delay = panel_delay_seconds
        self._timeout = timeout_seconds
        self._readers = max(1, readers)
        self._transport = transport
        # Shared by everything this service reads, so two imports at once are not twice the load on the site.
        self._free = asyncio.Semaphore(self._readers)

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            headers={"User-Agent": self._user_agent, "Accept-Language": "ms,en;q=0.8"},
            timeout=self._timeout,
            follow_redirects=True,
            transport=self._transport,
        )

    async def listings(self, institution_code: str, categories: list[tuple[str, str]]) -> AsyncIterator[ListingHtml]:
        waiting = list(categories)

        async def reader(out: Callable[[ListingHtml], None]) -> None:
            # One session per reader: the site keeps the chosen institution in it, so it is ticked only once.
            async with self._client() as client:
                filtered = False
                while waiting:
                    jenprog, category = waiting.pop(0)
                    url = f"{self._base}/ProgramPengajian/kategoriCalon/{category}"
                    if filtered:
                        await asyncio.sleep(self._delay)
                    html = await self._page(client, f"{url}?jenprog={jenprog}")
                    if not _is_filtered(html, institution_code):
                        await asyncio.sleep(self._delay)
                        html = await self._filter(client, url, jenprog, institution_code, html)
                        filtered = True
                    if not self._complete(html, 1):
                        await asyncio.sleep(self._delay * 2)
                        html = await self._page(client, f"{url}?page=1")
                    out((jenprog, category, 1, url, html))
                    for page in range(2, min(MAX_PAGES, math.ceil(result_count(html) / PAGE_SIZE)) + 1):
                        await asyncio.sleep(self._delay)
                        address = f"{url}?page={page}"
                        html = await self._page(client, address)
                        # A page cut short in transfer is read once more after a pause; a second failure stops the run.
                        if not self._complete(html, page):
                            await asyncio.sleep(self._delay * 2)
                            html = await self._page(client, address)
                        out((jenprog, category, page, address, html))

        async for item in self._side_by_side([reader] * min(self._readers, len(waiting))):
            yield item

    async def is_open(self, jenprog: str, category: str) -> bool:
        async with self._free, self._client() as client:
            await asyncio.sleep(self._delay)
            return result_count(await self._page(client, f"{self._base}/ProgramPengajian/kategoriCalon/{category}?jenprog={jenprog}")) > 0

    async def special_requirements(self, items: list[tuple[str, str, str]]) -> AsyncIterator[tuple[str, str, str | None, str | None]]:
        """Syarat Khas for (jenprog, category, programme code) items, as the page loads them when Syarat is pressed:
        open the category's list once for a session, then ask for each programme's panel. Yields (category, code,
        text or None when the panel is empty, error or None). A slow or failed answer is tried again a little later;
        if it still fails, only that panel (or that group, when its list will not open) is reported failed and the
        reading goes on."""
        by_category: dict[tuple[str, str], list[str]] = {}
        for jenprog, category, code in items:
            by_category.setdefault((jenprog, category), []).append(code)
        turns = [
            (jenprog, category, codes[i : i + PANELS_PER_TURN])
            for (jenprog, category), codes in by_category.items()
            for i in range(0, len(codes), PANELS_PER_TURN)
        ]

        def turn(jenprog: str, category: str, codes: list[str]):
            async def read(out: Callable[[tuple[str, str, str | None, str | None]], None]) -> None:
                list_url = f"{self._base}/ProgramPengajian/kategoriCalon/{category}?jenprog={jenprog}"
                async with self._client() as client:
                    try:
                        await self._page(client, list_url)
                    except EpanduanUnavailable as err:
                        for code in codes:
                            out((category, code, None, f"unavailable: {err}"))
                        return
                    for code in codes:
                        await asyncio.sleep(self._panel_delay)
                        headers = {"X-Requested-With": "XMLHttpRequest", "Referer": list_url}
                        try:
                            panel = await self._page(client, f"{self._base}/ProgramPengajian/modalSyarat/{category}/{code}", headers)
                        except EpanduanUnavailable as err:
                            out((category, code, None, f"unavailable: {err}"))
                            continue
                        out((category, code, requirement_text(panel), None))
                    await asyncio.sleep(self._delay)

            return read

        async for item in self._side_by_side([turn(*t) for t in turns]):
            yield item

    async def _side_by_side[T](self, jobs: list[Callable[[Callable[[T], None]], Awaitable[None]]]) -> AsyncIterator[T]:
        """Runs the jobs, as many at once as there are free readers, and yields what they hand over as it comes. The
        first error stops them all."""
        results: asyncio.Queue[T] = asyncio.Queue()

        async def run(job) -> None:
            async with self._free:
                await job(results.put_nowait)

        tasks = [asyncio.create_task(run(job)) for job in jobs]
        everything = asyncio.gather(*tasks)
        try:
            while not everything.done() or not results.empty():
                if results.empty():
                    item = asyncio.create_task(results.get())
                    await asyncio.wait({item, everything}, return_when=asyncio.FIRST_COMPLETED)
                    if not item.done():
                        item.cancel()
                        continue
                    yield item.result()
                else:
                    yield results.get_nowait()
            await everything
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            if everything.done() and not everything.cancelled():
                everything.exception()  # seen, also when the caller stopped first

    async def _filter(self, client: httpx.AsyncClient, url: str, jenprog: str, institution_code: str, form: str) -> str:
        """Ticks the institution and presses Cari; the site then shows the category with that filter."""
        token = _TOKEN.search(form)
        if not token:
            raise PageLayoutChanged("The search form has no token")
        return await self._with_retries(
            lambda: self._send(
                client.post(
                    url,
                    data={"_token": token.group(1), "carianIPTA[]": institution_code, "searching": ""},
                    headers={"Referer": f"{url}?jenprog={jenprog}"},
                )
            )
        )

    async def _page(self, client: httpx.AsyncClient, url: str, headers: dict[str, str] | None = None) -> str:
        return await self._with_retries(lambda: self._send(client.get(url, headers=headers)))

    @staticmethod
    async def _with_retries(call):
        """Runs a request, trying again after each wait in RETRY_WAITS when ePanduan does not answer."""
        for wait in (*RETRY_WAITS, None):
            try:
                return await call()
            except EpanduanUnavailable:
                if wait is None:
                    raise
                await asyncio.sleep(wait)

    @staticmethod
    def _complete(html: str, page: int) -> bool:
        try:
            parse_listing(html, page=page)
        except PageIncomplete:
            return False
        return True

    @staticmethod
    async def _send(request) -> str:
        try:
            response = await request
        except httpx.HTTPError as err:
            raise EpanduanUnavailable(f"ePanduan did not answer: {err.__class__.__name__}") from err
        if response.status_code != 200:
            raise EpanduanUnavailable(f"ePanduan answered {response.status_code}")
        return response.text


_TICKED = re.compile(r"<input[^>]*carianIPTA[^>]*>")


def _is_filtered(html: str, institution_code: str) -> bool:
    """Whether the search form shows only this institution ticked (the session may have been forgotten)."""
    ticked = [tag for tag in _TICKED.findall(html) if re.search(r"\bchecked\b", tag)]
    return len(ticked) == 1 and f'value="{institution_code}"' in ticked[0]
