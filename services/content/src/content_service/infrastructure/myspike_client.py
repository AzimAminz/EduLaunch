"""Reads two public lists on MySPIKE, JPK's own system, on pages anyone can open without an account: the programmes
accredited centres offer now, and the national standards (NOSS) with their industry. One page at a time, waiting before
each, with an honest user agent."""

from __future__ import annotations

import asyncio
import math
import re
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass

import httpx
from selectolax.lexbor import LexborHTMLParser

from ..domain.skills import OfferedProgramme, Standard, level_of, split_code

# Active programmes only (3), in the site's own order.
PROGRAMMES = "/index.php?r=umum-pb%2Findex-umum-program&PbprogramSearchAwam%5Bstatus_pbprogram%5D=3"
STANDARDS = "/index.php?r=umum-noss%2Findex-noss"
PAGE_SIZE = 50  # the most the site gives
# A ceiling, so a changed page can never make this walk on without end.
MAX_PAGES = 400
RETRY_WAITS = (15.0, 60.0)
# Records the site cannot show; with more than this the site itself is unwell and the reading is given up.
MAX_MISSING = 20
_SUMMARY = re.compile(r"Memaparkan\s*([\d,]+)\s*-\s*([\d,]+)\s*daripada\s*([\d,]+)")


class SkillsListUnreadable(Exception):
    """The site did not answer, or its page no longer looks as it did; the reading stops and keeps the old list."""


@dataclass(frozen=True)
class Page:
    total: int
    """How many rows the whole list has."""
    ids: list[str]
    """The site's own number of every row on this page, to notice rows missed or repeated between pages."""
    rows: list
    """OfferedProgramme or Standard."""
    missing: int = 0
    """Rows of this page the site could not show."""


def _table(html: str, columns: tuple[str, ...]) -> tuple[int, list[str], list[list[str]]]:
    """The rows' own numbers and the wanted columns of each, after checking that the page is whole and unchanged."""
    tree = LexborHTMLParser(html)
    text = re.sub(r"\s+", " ", tree.body.text(separator=" ") if tree.body else "")
    summary = _SUMMARY.search(text)
    if not summary:
        raise SkillsListUnreadable("The page no longer says how many programmes it lists")
    first, last, total = (int(n.replace(",", "")) for n in summary.groups())
    headers = [th.text(strip=True) for th in tree.css("table thead tr:first-child th")]
    try:
        wanted = [headers.index(c) for c in columns]
    except ValueError as err:
        raise SkillsListUnreadable(f"The table's columns changed: {headers}") from err
    lines = tree.css("table tbody tr[data-key]")
    if len(lines) != last - first + 1:
        raise SkillsListUnreadable(f"The page says {last - first + 1} rows but holds {len(lines)}")
    cells = [[td.text(separator=" ", strip=True) for td in tr.css("td")] for tr in lines]
    return total, [tr.attributes["data-key"] or "" for tr in lines], [[row[i] for i in wanted] for row in cells]


def parse_programmes(html: str) -> Page:
    total, ids, table = _table(html, ("Negeri Institusi", "Institusi Latihan", "Program Ditawarkan", "Tahap Program", "Status Program"))
    rows = []
    for state, centre, programme, level, status in table:
        named, at, tahap = split_code(programme), split_code(centre), level_of(level)
        # Rows without a level are short courses, not a certificate a student works towards.
        if status == "Aktif" and named and tahap is not None:
            rows.append(OfferedProgramme(named[0], named[1], tahap, at[1] if at else centre, state))
    return Page(total, ids, rows)


def parse_standards(html: str) -> Page:
    total, ids, table = _table(html, ("Kod NOSS", "Bahagian/Division", "Kumpulan/SubSektor"))
    rows = [Standard(code, d[1], industry) for code, division, industry in table if (d := re.match(r"(\d{2})\b", division))]
    return Page(total, ids, rows)


class MySpikeClient:
    def __init__(
        self,
        base_url: str,
        user_agent: str,
        delay_seconds: float = 4.0,
        transport: httpx.AsyncBaseTransport | None = None,
        retry_waits: tuple[float, ...] = RETRY_WAITS,
    ) -> None:
        self._base = base_url.rstrip("/")
        self._agent = user_agent
        self._delay = delay_seconds
        self._transport = transport
        self._waits = retry_waits

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            headers={"User-Agent": self._agent, "Accept-Language": "ms"}, timeout=60, follow_redirects=True, transport=self._transport
        )

    async def programmes(self) -> AsyncIterator[Page]:
        """The active accredited programmes, page by page."""
        async for page in self._walk(PROGRAMMES, parse_programmes):
            yield page

    async def industries(self) -> AsyncIterator[Page]:
        """Every NOSS with the industry (MSIC) it is registered under, page by page."""
        async for page in self._walk(STANDARDS, parse_standards):
            yield page

    async def _walk(self, path: str, parse: Callable[[str], Page]) -> AsyncIterator[Page]:
        async with self._client() as client:
            first = await self._read(client, path, parse, PAGE_SIZE, 1)
            if first is None:
                raise SkillsListUnreadable("The first page answers with an error")
            total = first.total
            if math.ceil(total / PAGE_SIZE) > MAX_PAGES:
                raise SkillsListUnreadable(f"The list says it has {total} rows, more than expected")
            yield first
            missing = 0
            for number in range(2, math.ceil(total / PAGE_SIZE) + 1):
                page = await self._read(client, path, parse, PAGE_SIZE, number)
                if page is None:
                    page = await self._around(client, path, parse, number, total)
                missing += page.missing
                if missing > MAX_MISSING:
                    raise SkillsListUnreadable(f"{missing} rows could not be read")
                yield page

    async def _around(self, client: httpx.AsyncClient, path: str, parse: Callable[[str], Page], number: int, total: int) -> Page:
        """One record the site itself cannot show takes the whole page with it: the page is read again in smaller
        parts, then row by row, so only that record is left out."""
        ids: list[str] = []
        rows: list = []
        missing = 0
        start = (number - 1) * PAGE_SIZE
        for ten in range(start // 10 + 1, math.ceil(min(start + PAGE_SIZE, total) / 10) + 1):
            part = await self._read(client, path, parse, 10, ten)
            singles = [part] if part else [await self._read(client, path, parse, 1, n) for n in range((ten - 1) * 10 + 1, min(ten * 10, total) + 1)]
            for one in singles:
                if one is None:
                    missing += 1
                else:
                    ids += one.ids
                    rows += one.rows
        return Page(total, ids, rows, missing)

    async def _read(self, client: httpx.AsyncClient, path: str, parse: Callable[[str], Page], size: int, number: int) -> Page | None:
        """One page; None when the site answers 500 for it, which its broken records do every time."""
        url = f"{self._base}{path}&per-page={size}&page={number}"
        for wait in (*self._waits, None):
            await asyncio.sleep(self._delay)
            try:
                res = await client.get(url)
                if res.status_code == 500:
                    return None
                res.raise_for_status()
                return parse(res.text)
            except (httpx.HTTPError, SkillsListUnreadable) as err:
                if wait is None:
                    raise SkillsListUnreadable(f"Page {number}: {err or type(err).__name__}") from err
                await asyncio.sleep(wait)
        raise AssertionError("unreachable")
