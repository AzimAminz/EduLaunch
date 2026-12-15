"""MASCO 2020 (Malaysia Standard Classification of Occupations) as the Ministry of Human Resources (KESUMA) publishes
it on its eMASCO portal: one page per code, from major group (1 digit) down to occupation (4 digits, dash, 2 digits).

Only facts are kept: the code, its titles in Bahasa Melayu and English, the codes under it, the "critical occupation"
and TVET labels, the starting-salary guide by qualification, and the NEC fields of study an occupation is linked to.
Descriptions and task lists stay on eMASCO (students follow the link), as its terms ask.
"""

from __future__ import annotations

import html
import re
from dataclasses import dataclass, field

_CODE = re.compile(r"^(\d{1,4}|\d{4}-\d{2})$")
_LINK = re.compile(r'href="(?:https://emasco\.mohr\.gov\.my)?/masco/(\d{1,4}(?:-\d{2})?)"')
_COMPARE = re.compile(r"\$store\.compare\.add\('([^']+)','((?:[^'\\]|\\.)*)','((?:[^'\\]|\\.)*)'\)")
_TAG = re.compile(r"<[^>]+>")
# Icons and scripts sit between headings and their values; they carry no facts.
_NOISE = re.compile(r"<(svg|script|style)\b.*?</\1>|<!--.*?-->", re.DOTALL)
_SALARY_START = re.compile(r"Panduan Gaji Permulaan\s*</a>")
_HEADING = re.compile(
    r'Kod MASCO</div>\s*<div[^>]*>\s*([\d-]+)\s*</div>.*?<div class="font-bold text-3xl uppercase">\s*([^<]+?)\s*</div>',
    re.DOTALL,
)
_SALARY_PAIR = re.compile(r"<div>\s*([^<:]+?)\s*:\s*</div>\s*<div[^>]*>\s*RM\s*([\d,]+)\s*</div>")
_NEC_TAB = re.compile(r"activeTab === 'nec'\"\s*class=\"tab-content\">(.*?)</ul>", re.DOTALL)
_NEC_ITEM = re.compile(r"<div[^>]*>\s*(\d{4})\s*</div>\s*([^<]+?)\s*</a>")
_BADGE = re.compile(r'<div class="font-semibold text-sm uppercase">\s*([^<]+?)\s*</div>')


class MascoLayoutChanged(Exception):
    """The page no longer looks the way the reader expects; nothing is guessed."""


@dataclass(frozen=True)
class Salary:
    """One line of KESUMA's starting-salary guide, as written: "Diploma" RM 2,950."""

    qualification: str
    amount: int


@dataclass(frozen=True)
class NecField:
    code: str
    name: str


@dataclass(frozen=True)
class MascoPage:
    code: str
    title: str
    title_en: str | None
    children: tuple[str, ...]
    critical: bool = False
    tvet: bool = False
    salaries: tuple[Salary, ...] = field(default_factory=tuple)
    nec: tuple[NecField, ...] = field(default_factory=tuple)


def level(code: str) -> int:
    """1 major group, 2 sub-major, 3 minor, 4 unit group, 5 occupation."""
    return 5 if "-" in code else len(code)


def _child_of(parent: str, code: str) -> bool:
    if level(code) != level(parent) + 1:
        return False
    return code.startswith(parent + "-") if level(code) == 5 else code.startswith(parent)


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(_TAG.sub(" ", text))).strip()


def parse_page(page: str, code: str) -> MascoPage:
    if not _CODE.match(code):
        raise ValueError(f"Not a MASCO code: {code}")
    page = _NOISE.sub("", page)
    titles = {c: (bm, en) for c, bm, en in _COMPARE.findall(page)}
    heading = _HEADING.search(page)
    if code in titles:
        title, title_en = (_clean(t.replace("\\'", "'")) for t in titles[code])
    elif heading and heading.group(1) == code:
        # Major and sub-major groups have no "compare" button, so no English title on the page.
        title, title_en = _clean(heading.group(2)), ""
    else:
        raise MascoLayoutChanged(f"No title found for {code}")
    children = tuple(dict.fromkeys(c for c in _LINK.findall(page) if _child_of(code, c)))
    badges = {b.strip().upper() for b in _BADGE.findall(page)}
    salaries: tuple[Salary, ...] = ()
    # The heading also appears in the menu; the guide is the short grid right after the one in the page body:
    # "Diploma:" RM 2,950, "Ijazah:" RM 3,190.
    for start in _SALARY_START.finditer(page):
        grid = page[start.end() : start.end() + 1500].split("Kenaikan Gaji", 1)[0]
        salaries = tuple(Salary(_clean(q), int(a.replace(",", ""))) for q, a in _SALARY_PAIR.findall(grid))
        if salaries:
            break
    nec: tuple[NecField, ...] = ()
    tab = _NEC_TAB.search(page)
    if tab:
        nec = tuple(dict.fromkeys(NecField(c, _clean(n)) for c, n in _NEC_ITEM.findall(tab.group(1))))
    return MascoPage(code, title, title_en or None, children, "KRITIKAL" in badges, "TVET" in badges, salaries, nec)
