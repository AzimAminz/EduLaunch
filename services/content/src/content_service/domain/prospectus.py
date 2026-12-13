"""Reading programme lists from a university prospectus PDF.

The local model only proposes. Every proposal must quote the page word for word, the programme name must be in that
quote, the level is worked out from the name (never taken from the model), and a duration is kept only when its
number is in the quote. Whatever fails a check is dropped, so an admin only sees lines the PDF really says.
"""

from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass

MAX_PAGES = 120
MAX_CANDIDATE_PAGES = 40
MAX_PAGE_CHARS = 3500
MAX_FOUND = 300

# The level comes from the programme's own name, most specific first.
LEVELS: list[tuple[str, re.Pattern[str]]] = [
    ("degree", re.compile(r"\b(sarjana muda|ijazah sarjana muda|bachelor)\b", re.IGNORECASE)),
    ("foundation", re.compile(r"\b(asasi|foundation)\b", re.IGNORECASE)),
    ("diploma", re.compile(r"\bdiploma\b", re.IGNORECASE)),
    ("certificate", re.compile(r"\b(sijil|certificate)\b", re.IGNORECASE)),
]
# Postgraduate names are not programmes students enter after school.
POSTGRADUATE = re.compile(r"\b(sarjana(?! muda)|master|doktor falsafah|phd|doctor of philosophy)\b", re.IGNORECASE)

DURATION = re.compile(r"(\d+(?:[.,]5)?)\s*(tahun|years?|semester|semesters)", re.IGNORECASE)

PROMPT = (
    "Anda membaca satu halaman prospektus universiti di Malaysia. Senaraikan program pengajian peringkat asasi, "
    "sijil, diploma atau sarjana muda yang ditawarkan dalam teks ini sahaja. Jangan teka dan jangan tambah program "
    "yang tiada dalam teks. Untuk setiap program beri: name (nama penuh program seperti dalam teks), duration "
    "(tempoh pengajian seperti dalam teks, atau null) dan quote (satu baris yang disalin tepat daripada teks dan "
    "mengandungi nama program). Jawab JSON sahaja dalam bentuk "
    '{"programmes": [{"name": "...", "duration": null, "quote": "..."}]}. '
    'Jika tiada program, jawab {"programmes": []}.'
)


@dataclass(frozen=True)
class ProspectusProgramme:
    name: str
    level: str
    duration_semesters: int | None
    page: int
    quote: str

    def to_dict(self) -> dict:
        return asdict(self)


def normalise(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def level_of(name: str) -> str | None:
    if POSTGRADUATE.search(name) and not re.search(r"sarjana muda", name, re.IGNORECASE):
        return None
    for level, pattern in LEVELS:
        if pattern.search(name):
            return level
    return None


def candidate_pages(pages: list[str]) -> list[int]:
    """Pages (0-based) that name at least one programme level, the ones worth asking the model about."""
    return [i for i, text in enumerate(pages) if any(p.search(text) for _, p in LEVELS)][:MAX_CANDIDATE_PAGES]


def messages_for(page_text: str) -> list[dict]:
    return [
        {"role": "system", "content": PROMPT},
        {"role": "user", "content": page_text[:MAX_PAGE_CHARS]},
    ]


def parse_answer(raw: str) -> list[dict]:
    """The model's JSON (possibly wrapped in a code fence or text); anything unreadable gives nothing."""
    match = re.search(r"\{.*\}", raw, re.DOTALL)
    if not match:
        return []
    try:
        data = json.loads(match.group(0))
    except ValueError:
        return []
    items = data.get("programmes") if isinstance(data, dict) else None
    return [i for i in items if isinstance(i, dict)] if isinstance(items, list) else []


def semesters_from(duration: str, quote: str) -> int | None:
    """Semesters from the stated duration, only when the same number and unit are in the quote."""
    m = DURATION.search(duration or "")
    if not m:
        return None
    number, unit = m.group(1).replace(",", "."), m.group(2).lower()
    if not re.search(rf"\b{re.escape(m.group(1))}\s*{re.escape(m.group(2))}", quote, re.IGNORECASE):
        return None
    value = float(number)
    semesters = value if unit.startswith("semester") else value * 2
    return int(semesters) if semesters == int(semesters) and 1 <= semesters <= 14 else None


def checked(items: list[dict], page_text: str, page_no: int) -> list[ProspectusProgramme]:
    """Keeps only proposals whose quote is on the page and contains the name, with a level from the name."""
    page = normalise(page_text)
    kept: list[ProspectusProgramme] = []
    for item in items:
        name = str(item.get("name") or "").strip()
        quote = str(item.get("quote") or "").strip()
        if not (8 <= len(name) <= 160) or not quote or len(quote) > 400:
            continue
        if normalise(quote) not in page or normalise(name) not in normalise(quote):
            continue
        level = level_of(name)
        if not level:
            continue
        duration = str(item.get("duration") or "")
        kept.append(
            ProspectusProgramme(re.sub(r"\s+", " ", name), level, semesters_from(duration, quote), page_no, quote)
        )
    return kept


def dedupe(found: list[ProspectusProgramme]) -> list[ProspectusProgramme]:
    """One row per programme name (the first page it appears on, with a duration when any page gave one)."""
    by_name: dict[str, ProspectusProgramme] = {}
    for p in found:
        key = normalise(p.name)
        current = by_name.get(key)
        if current is None or current.duration_semesters is None and p.duration_semesters is not None:
            by_name[key] = p
    return list(by_name.values())[:MAX_FOUND]
