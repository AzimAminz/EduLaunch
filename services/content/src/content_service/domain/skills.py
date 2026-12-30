"""Skills programmes (SKM 1-3, DKM, DLKM) that JPK's accredited centres offer now, as MySPIKE lists them."""

from __future__ import annotations

import re
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass

# "Pembuatan Pakaian Wanita [TA-011-2:2012]", "SEKOLAH MENENGAH KEBANGSAAN SYED HUSSEIN [K05606]"
_WITH_CODE = re.compile(r"^(?P<name>.*?)\s*\[(?P<code>[^\[\]]+)\]$", re.DOTALL)
LEVELS = {
    "skm tahap 1": 1,
    "skm tahap 2": 2,
    "skm tahap 3": 3,
    "diploma kemahiran malaysia": 4,
    "diploma lanjutan kemahiran malaysia": 5,
    "diploma lanjutankemahiran malaysia": 5,  # as the site writes it
}


@dataclass(frozen=True)
class OfferedProgramme:
    """One row: one programme at one centre."""

    name: str
    code: str
    level: int
    centre: str
    state: str


@dataclass(frozen=True)
class Standard:
    """A national occupational skills standard (NOSS) and the industry it is registered under (MSIC 2008)."""

    code: str
    division: str
    industry: str


@dataclass(frozen=True)
class SkillProgramme:
    """One course at one level, whoever teaches it."""

    name: str
    level: int
    codes: tuple[str, ...]
    centres: int


def split_code(text: str) -> tuple[str, str] | None:
    m = _WITH_CODE.match(re.sub(r"\s+", " ", text).strip())
    return (m["name"].strip(), m["code"].strip()) if m and m["name"].strip() else None


def level_of(text: str) -> int | None:
    return LEVELS.get(re.sub(r"\s+", " ", text).strip().lower())


def _plain(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", name.casefold().replace("&", "dan")).strip()


_SMALL = {"dan", "atau", "di", "ke", "dengan", "untuk", "bagi", "oleh", "pada", "dari", "daripada", "secara"}
# Short forms with a vowel; one without ("CNC", "HVAC") is told by that, one with a digit ("3D") by the digit.
_SHORT_FORMS = {"TVET", "BEV", "SME", "CAD", "CAM", "HVAC", "CAE", "ICT", "RT-D", "OSH"}


def readable(name: str) -> str:
    """JPK writes many names all in capitals; they are shown like the others, short forms kept."""
    name = re.sub(r"(?<=\w)\(", " (", re.sub(r"\s+", " ", name)).strip()
    if not name.isupper():
        return name

    def word(m: re.Match[str]) -> str:
        w = m[0]
        if w in _SHORT_FORMS or any(c.isdigit() for c in w) or not re.search("[AEIOU]", w):
            return w
        if w.lower() in _SMALL and m.start() > 0:
            return w.lower()
        return "-".join(part.capitalize() for part in w.split("-"))

    return re.sub(r"[\w-]*\w", word, name)


def programmes(rows: Iterable[OfferedProgramme]) -> list[SkillProgramme]:
    """The rows as courses, each with how many centres teach it. The same course under an older and a newer standard, or
    written "&" here and "dan" there, is one course; a centre listed twice counts once."""
    rows = list(rows)
    groups: dict[tuple[str, int], list[OfferedProgramme]] = {}
    for row in rows:
        groups.setdefault((_plain(row.name), row.level), []).append(row)
    # One spelling at every level: as most rows write it, before one that is all capitals.
    spellings: dict[str, Counter[str]] = {}
    for row in rows:
        spellings.setdefault(_plain(row.name), Counter())[row.name] += 1
    names = {key: readable(max(sorted(n), key=lambda x: (not x.isupper(), n[x]))) for key, n in spellings.items()}
    out = []
    for (key, level), same in groups.items():
        out.append(SkillProgramme(names[key], level, tuple(sorted({r.code for r in same})), len({r.centre for r in same})))
    return sorted(out, key=lambda p: (p.level, p.name.casefold()))


def division_of(code: str) -> str | None:
    """Standards written since 2016 carry their industry in the code: "F432-005-3:2019" is division 43."""
    m = re.match(r"^[A-Z](\d{2})\d-", code)
    return m[1] if m else None
