"""Builds the MASCO 2020 snapshot the catalogue loads as reference data, from KESUMA's eMASCO portal.

    uv run python -m content_service.tools.masco_snapshot --out ../catalogue/src/seed/data/masco-2020.json

Walks every code from the ten major groups down to occupations (about 7,000 pages), a few at a time with a pause,
with the project's honest user agent. Each page read is kept in a cache folder, so a stopped run carries on where it
left off. A page that does not parse stops the run: nothing is guessed.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path

import httpx

from ..config import Settings
from ..domain.masco import MascoPage, level, parse_page

BASE = "https://emasco.mohr.gov.my/masco/"
MAJOR_GROUPS = [str(n) for n in range(10)]
RETRY_WAITS = (10.0, 30.0)


async def fetch(client: httpx.AsyncClient, code: str, cache: Path, delay: float) -> MascoPage:
    cached = cache / f"{code}.html"
    if cached.exists():
        return parse_page(cached.read_text(encoding="utf-8"), code)
    for wait in (*RETRY_WAITS, None):
        try:
            res = await client.get(BASE + code)
            res.raise_for_status()
            break
        except httpx.HTTPError:
            if wait is None:
                raise
            await asyncio.sleep(wait)
    await asyncio.sleep(delay)
    page = parse_page(res.text, code)
    cached.write_text(res.text, encoding="utf-8")
    return page


async def crawl(cache: Path, workers: int, delay: float, user_agent: str) -> dict[str, MascoPage]:
    pages: dict[str, MascoPage] = {}
    queue: asyncio.Queue[str] = asyncio.Queue()
    for code in MAJOR_GROUPS:
        queue.put_nowait(code)
    async with httpx.AsyncClient(
        headers={"User-Agent": user_agent, "Accept-Language": "ms,en;q=0.8"}, timeout=60, follow_redirects=True
    ) as client:

        async def worker() -> None:
            while True:
                code = await queue.get()
                try:
                    page = await fetch(client, code, cache, delay)
                    pages[code] = page
                    for child in page.children:
                        if child not in pages:
                            queue.put_nowait(child)
                    if len(pages) % 200 == 0:
                        print(f"{len(pages)} pages read, {queue.qsize()} waiting", flush=True)
                finally:
                    queue.task_done()

        tasks = [asyncio.create_task(worker()) for _ in range(workers)]
        join = asyncio.create_task(queue.join())
        done, _ = await asyncio.wait([join, *tasks], return_when=asyncio.FIRST_COMPLETED)
        for t in tasks:
            t.cancel()
        for t in done:
            if t is not join and t.exception():
                raise t.exception()  # type: ignore[misc]
    return pages


def snapshot(pages: dict[str, MascoPage]) -> dict:
    ordered = sorted(pages.values(), key=lambda p: p.code)
    return {
        "edition": "MASCO 2020",
        "source": "eMASCO, Kementerian Sumber Manusia (KESUMA)",
        "url": "https://emasco.mohr.gov.my",
        "retrievedAt": datetime.now(UTC).date().isoformat(),
        "groups": [{"code": p.code, "title": p.title, "titleEn": p.title_en} for p in ordered if level(p.code) <= 3],
        "unitGroups": [
            {
                "code": p.code,
                "title": p.title,
                "titleEn": p.title_en,
                "critical": p.critical,
                "salaries": [asdict(s) for s in p.salaries],
            }
            for p in ordered
            if level(p.code) == 4
        ],
        "occupations": [
            {"code": p.code, "title": p.title, "titleEn": p.title_en, "tvet": p.tvet, "nec": [n.code for n in p.nec]}
            for p in ordered
            if level(p.code) == 5
        ],
    }


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    args.add_argument("--out", required=True, type=Path)
    args.add_argument("--cache", type=Path, default=Path(".cache/emasco"))
    args.add_argument("--workers", type=int, default=3)
    args.add_argument("--delay", type=float, default=0.5)
    a = args.parse_args()
    a.cache.mkdir(parents=True, exist_ok=True)
    pages = asyncio.run(crawl(a.cache, a.workers, a.delay, Settings().crawler_user_agent))
    data = snapshot(pages)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(
        f"wrote {a.out}: {len(data['groups'])} groups, {len(data['unitGroups'])} unit groups, {len(data['occupations'])} occupations",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
