import asyncio
import re

import httpx
import pytest

from content_service.application.read_skills import ReadSkills
from content_service.domain.skills import (
    OfferedProgramme,
    SkillProgramme,
    Standard,
    division_of,
    level_of,
    programmes,
    readable,
    split_code,
)
from content_service.infrastructure.course_sorter import Course, CourseSorter
from content_service.infrastructure.local_models import ModelUnavailable
from content_service.infrastructure.myspike_client import (
    MySpikeClient,
    Page,
    SkillsListUnreadable,
    parse_programmes,
    parse_standards,
)

HEAD = "<th>Bil</th><th>Negeri Institusi</th><th>Institusi Latihan</th><th><a>Program Ditawarkan</a></th><th>Tahap Program</th><th>Status Program</th>"


def page_html(first, last, total, status="Aktif", level="SKM Tahap 2", head=HEAD):
    """The list as MySPIKE writes it, with made-up centres."""
    rows = "".join(
        f'<tr data-key="{n}"><td>{n}</td><td>PERAK</td><td>PUSAT UJIAN {n} <br />[K{n:05}]</td>'
        f"<td>Kursus Ujian &amp; Contoh {n} <br />[TA-{n:03}-2:2012]</td><td>{level}</td><td><span>{status}</span></td></tr>"
        for n in range(first, last + 1)
    )
    return (
        f"<body><div>Memaparkan <b>{first}-{last}</b> daripada <b>{total:,}</b> items.</div>"
        f"<table><thead><tr>{head}</tr><tr><td>filters</td></tr></thead><tbody>{rows}</tbody></table></body>"
    )


class Site:
    """MySPIKE with `total` programmes, some of which it cannot show."""

    def __init__(self, total, broken=()):
        self.total = total
        self.broken = set(broken)
        self.asked = []

    def __call__(self, request):
        q = request.url.params
        size, number = int(q["per-page"]), int(q["page"])
        self.asked.append((size, number))
        first, last = (number - 1) * size + 1, min(number * size, self.total)
        if self.broken & set(range(first, last + 1)):
            return httpx.Response(500)
        return httpx.Response(200, text=page_html(first, last, self.total))


def client(handler):
    return MySpikeClient("https://spike.test", "test", delay_seconds=0, transport=httpx.MockTransport(handler), retry_waits=(0.0,))


async def every(pages):
    return [p async for p in pages]


def test_reads_names_codes_levels_and_centres():
    assert split_code("Pembuatan  Pakaian Wanita [TA-011-2:2012]") == ("Pembuatan Pakaian Wanita", "TA-011-2:2012")
    assert split_code("tanpa kod") is None
    assert [level_of(x) for x in ("SKM Tahap 3", "Diploma Kemahiran Malaysia", "Diploma LanjutanKemahiran Malaysia", "Tiada Tahap")] == [3, 4, 5, None]
    page = parse_programmes(page_html(1, 2, 2))
    assert page.rows[0] == OfferedProgramme("Kursus Ujian & Contoh 1", "TA-001-2:2012", 2, "K00001", "PERAK")


def test_leaves_out_closed_programmes_and_short_courses():
    assert parse_programmes(page_html(1, 2, 2, status="Sekat Pengambilan")).rows == []
    assert parse_programmes(page_html(1, 2, 2, level="Tiada Tahap")).rows == []


@pytest.mark.parametrize("html", ["<body>Penyelenggaraan</body>", page_html(1, 2, 2, head="<th>Bil</th>"), page_html(1, 2, 2).replace('data-key="2"', "")])
def test_a_page_that_changed_or_was_cut_is_refused(html):
    with pytest.raises(SkillsListUnreadable):
        parse_programmes(html)


def test_reads_the_industry_of_a_standard():
    html = (
        "<body>Memaparkan 1-1 daripada 1 items.<table><thead><tr><th>Bil</th><th>Kod NOSS</th><th>Bahagian/Division</th><th>Kumpulan/SubSektor</th></tr></thead>"
        '<tbody><tr data-key="5"><td>1</td><td>MC-024-4:2012</td><td>25 - Manufacture of metal</td><td>259-Other metal</td></tr></tbody></table></body>'
    )
    assert parse_standards(html).rows == [Standard("MC-024-4:2012", "25", "259-Other metal")]
    assert division_of("F432-005-3:2019") == "43" and division_of("MC-024-4:2012") is None


def test_steps_around_a_record_the_site_cannot_show():
    site = Site(120, broken={73})
    pages = asyncio.run(every(client(site).programmes()))
    ids = [i for p in pages for i in p.ids]
    assert sum(p.missing for p in pages) == 1
    assert len(ids) == len(set(ids)) == 119 and "73" not in ids
    # The page in tens, and only the ten with the fault row by row.
    assert [n for s, n in site.asked if s == 10] == [6, 7, 8, 9, 10] and [n for s, n in site.asked if s == 1] == list(range(71, 81))


def test_gives_up_when_the_site_is_unwell():
    with pytest.raises(SkillsListUnreadable):
        asyncio.run(every(client(Site(120, broken=set(range(51, 121)))).programmes()))
    with pytest.raises(SkillsListUnreadable):
        asyncio.run(every(client(lambda _: httpx.Response(503)).programmes()))


def test_the_same_course_is_listed_once_a_level():
    def row(name, code, level, centre):
        return OfferedProgramme(name, code, level, centre, "PERAK")

    found = programmes(
        [
            row("Operasi Kimpalan", "MC-1", 2, "A"),
            row("OPERASI KIMPALAN", "C259-1", 2, "B"),
            row("Operasi Kimpalan", "MC-1", 2, "A"),
            row("Operasi Kimpalan", "MC-2", 3, "A"),
            row("Pendawaian & Kabel", "EE-1", 2, "A"),
            row("Pendawaian dan Kabel", "EE-1", 2, "C"),
        ]
    )
    assert [(p.name, p.level, p.centres) for p in found] == [("Operasi Kimpalan", 2, 2), ("Pendawaian & Kabel", 2, 2), ("Operasi Kimpalan", 3, 1)]
    assert found[0].codes == ("C259-1", "MC-1")


class Store:
    def __init__(self, before=0):
        self.before = before
        self.kept = None
        self.error = None
        self.industries = {}
        self.fields = {}
        self.near = {}

    def start(self, requested_by):
        return "run"

    def progress(self, *_):
        pass

    def count(self):
        return self.before

    def finish(self, run_id, found):
        self.kept = found

    def fail(self, run_id, error):
        self.error = error

    def save_industries(self, rows):
        self.industries |= {s.code: s for s in rows}

    def unsorted(self):
        known = lambda p: [self.industries[c] for c in p.codes if c in self.industries]
        return [
            {"name": p.name, "codes": list(p.codes), "divisions": [s.division for s in known(p)], "industries": [s.industry for s in known(p)]}
            for p in self.kept or []
            if p.name not in self.fields
        ]

    def sorted_names(self):
        return set(self.fields)

    def place(self, name, field, method):
        self.fields[name] = field

    def main_fields(self):
        return {n: {"field": f} for n, f in self.fields.items()}

    def industries_of(self):
        return {}

    def related(self):
        return [{"kind": k, "name": n} for k, n in self.near]

    def relate(self, kind, name, fields, method):
        self.near[kind, name] = fields


class Source:
    def __init__(self, pages):
        self._pages = pages

    async def programmes(self):
        for p in self._pages:
            yield p

    async def industries(self):
        yield Page(1, ["1"], [Standard("MC-1", "25", "259-Metal")])


class Catalogue:
    def course_fields(self):
        fields = [{"key": k, "name": k, "work": k} for k in ("nursing", "manufacturing_materials", "electrical_electronic")]
        return {"fields": fields, "industries": {"25": ["manufacturing_materials"], "43": ["electrical_electronic"], "96": []}}

    def college_courses(self):
        return [{"name": "Teknologi Kimpalan", "note": "Kerja kimpalan."}]

    def programme_fields(self):
        return [{"name": "Diploma Kejururawatan", "field": "nursing"}]


class Sorter:
    together = 2

    def __init__(self, down=False):
        self.down = down
        self.given = {}

    def fields_of(self, courses, work):
        if self.down:
            raise ModelUnavailable("off")
        self.given |= {c.name: list(c.allowed) for c in courses}
        return [next(iter(c.allowed), None) for c in courses]

    def related_to(self, courses, work):
        if self.down:
            raise ModelUnavailable("off")
        self.asked = [*getattr(self, "asked", []), *(c.name for c in courses)]
        return [None if c.name == "Pendawaian" else [k for k in work if k != c.allowed[0]][:1] for c in courses]


def rows(*items):
    return [OfferedProgramme(name, code, 2, f"K{i}", "PERAK") for i, (name, code) in enumerate(items)]


def test_reads_the_list_and_places_each_course_within_its_industry():
    items = rows(("Kimpalan", "MC-1"), ("Pendawaian", "F432-005-2:2019"), ("Dandanan", "S960-001-2:2019"), ("Tidak Diketahui", "ZZ-9"))
    store, sorter = Store(), Sorter()
    use = ReadSkills(store, Source([Page(4, ["1", "2", "3", "4"], items)]), Catalogue(), sorter)
    asyncio.run(use.run("run"))
    assert store.error is None and len(store.kept) == 4
    assert sorter.given["Kimpalan"] == ["manufacturing_materials"] and sorter.given["Pendawaian"] == ["electrical_electronic"]
    assert sorter.given["Dandanan"] == [] and store.fields["Dandanan"] is None
    assert len(sorter.given["Tidak Diketahui"]) == 3 and len(sorter.given["Teknologi Kimpalan"]) == 3


def test_asks_once_which_other_fields_each_course_and_diploma_prepares_for():
    items = rows(("Kimpalan", "MC-1"), ("Pendawaian", "F432-005-2:2019"), ("Dandanan", "S960-001-2:2019"))
    store, sorter = Store(), Sorter()
    use = ReadSkills(store, Source([Page(3, ["1", "2", "3"], items)]), Catalogue(), sorter)
    asyncio.run(use.run("run"))
    # A course no field fits prepares for none of the others; one the answer left out stays to be asked again.
    assert store.near == {
        ("programme", "Diploma Kejururawatan"): ["manufacturing_materials"],
        ("course", "Kimpalan"): ["nursing"],
        ("course", "Teknologi Kimpalan"): ["manufacturing_materials"],
    }
    sorter.asked = []
    asyncio.run(use.sort())
    assert sorter.asked == ["Pendawaian"]


@pytest.mark.parametrize(
    ("before", "pages"),
    [
        (10, [Page(1, ["1"], rows(("Kimpalan", "MC-1")))]),  # far shorter than before
        (0, [Page(100, ["1"], rows(("Kimpalan", "MC-1")))]),  # not the whole list
        (0, [Page(1, ["1"], [])]),
    ],
)
def test_a_doubtful_reading_leaves_the_list_as_it_was(before, pages):
    store = Store(before)
    asyncio.run(ReadSkills(store, Source(pages), Catalogue(), Sorter()).run("run"))
    assert store.kept is None and store.error


def test_courses_wait_while_the_ai_is_off():
    store = Store()
    asyncio.run(ReadSkills(store, Source([Page(1, ["1"], rows(("Kimpalan", "MC-1")))]), Catalogue(), Sorter(down=True)).run("run"))
    assert store.error is None and store.fields == {} and len(store.kept) == 1


def answer(content):
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]}, request=httpx.Request("POST", "http://ai"))


WORK = {"nursing": "Nursing: care", "law": "Law: clerks", "sports": "Sports: coaching"}


def test_the_ai_is_given_only_the_course_and_may_only_pick_an_allowed_field(monkeypatch):
    sent = {}

    def post(url, json, headers, timeout):
        sent.update(url=url, body=json, headers=headers)
        return answer('{"field": "nursing"}')

    sorter = CourseSorter("https://ai.test/v1/", "k", "m", busy_waits=())
    ask = lambda: sorter.fields_of([Course("Kursus", "Industry: x", ("nursing",))], WORK)
    monkeypatch.setattr(httpx, "post", post)
    assert ask() == ["nursing"]
    assert sent["url"] == "https://ai.test/v1/chat/completions" and sent["headers"] == {"authorization": "Bearer k"}
    assert sent["body"]["model"] == "m"
    assert sent["body"]["response_format"]["json_schema"]["schema"]["properties"]["field"]["enum"] == ["nursing", "none"]
    monkeypatch.setattr(httpx, "post", lambda *a, **k: answer('{"field": "none"}'))
    assert ask() == [None]
    monkeypatch.setattr(httpx, "post", lambda *a, **k: answer('{"field": "law"}'))
    with pytest.raises(ModelUnavailable):
        ask()
    monkeypatch.setattr(httpx, "post", lambda *a, **k: httpx.Response(401, request=httpx.Request("POST", "http://ai")))
    with pytest.raises(ModelUnavailable, match="HTTP 401"):
        ask()
    assert sorter.fields_of([Course("Dandanan", "", ())], WORK) == [None]


def test_many_courses_go_in_one_request_and_a_doubtful_answer_is_asked_again(monkeypatch):
    asked = []

    def post(url, json, headers, timeout):
        asked.append(json["messages"][1]["content"])
        if len(asked) == 1:
            return answer('{"courses": [{"id": 0, "field": "nursing"}, {"id": 1, "field": "law"}, {"id": 2, "field": "none"}]}')
        return answer('{"field": "sports"}')

    monkeypatch.setattr(httpx, "post", post)
    courses = [Course("A", "", ("nursing", "law")), Course("B", "", ("sports",)), Course("C", "", ("law",)), Course("D", "", ()), Course("E", "", ("sports",))]
    # B was given a field its industry does not have, and E was left out: each is asked by itself. D has nothing to ask.
    assert CourseSorter("https://ai.test/v1", "k", busy_waits=()).fields_of(courses, WORK) == ["nursing", "sports", None, None, "sports"]
    assert len(asked) == 3 and "Course: B" in asked[1] and "Course: E" in asked[2]
    assert (CourseSorter("x", "k").together, CourseSorter("x").together) == (40, 1)


def test_related_fields_leave_out_the_main_one_and_what_is_not_a_field(monkeypatch):
    monkeypatch.setattr(httpx, "post", lambda *a, **k: answer('{"courses": [{"id": 0, "related": ["law", "nursing", "law", "x"]}, {"id": 2, "related": []}]}'))
    courses = [Course(n, "", ("nursing",)) for n in "ABC"]
    assert CourseSorter("https://ai.test/v1", "k", busy_waits=()).related_to(courses, WORK) == [["law"], None, []]


@pytest.mark.integration
def test_the_database_keeps_the_last_list_and_an_admins_choice():
    """On temporary tables of this connection only, so the real list is never touched."""
    from pathlib import Path

    from psycopg_pool import ConnectionPool

    from content_service.config import get_settings
    from content_service.infrastructure.skills_repository import PostgresSkills

    sql = "".join((Path(__file__).parents[1] / "migrations" / f).read_text() for f in ("0008_skill_programmes.sql", "0009_related_fields.sql"))
    pool = ConnectionPool(get_settings().database_url, min_size=1, max_size=1, open=True)
    with pool.connection() as conn:
        conn.execute(re.sub(r"create table if not exists", "create temp table", sql).replace("index if not exists", "index"))
        assert conn.execute("select 'skill_programme'::regclass::text, relpersistence from pg_class where oid = 'skill_programme'::regclass").fetchone()[1] == "t"
    skills = PostgresSkills(pool)
    run = skills.start(None)
    assert run and skills.start(None) is None
    skills.finish(run, [SkillProgramme("Kimpalan", 2, ("MC-1",), 3), SkillProgramme("Kimpalan", 3, ("MC-2",), 1)])
    assert (skills.latest()["status"], skills.latest()["added"], skills.count()) == ("done", 2, 2)
    skills.save_industries([Standard("MC-1", "25", "259-Metal")])
    assert skills.unsorted() == [{"name": "Kimpalan", "codes": ["MC-1", "MC-2"], "divisions": ["25"], "industries": ["259-Metal"]}]
    skills.place("Kimpalan", "manufacturing_materials", "ai")
    skills.place("Kimpalan", "mechanical_engineering", "admin")
    skills.place("Kimpalan", "nursing", "ai")
    assert skills.unsorted() == [] and skills.courses()[0]["field"] == "mechanical_engineering"
    assert skills.industries_of() == {"Kimpalan": ["259-Metal"]}
    skills.relate("course", "Kimpalan", ["nursing"], "ai")
    skills.relate("course", "Kimpalan", ["civil_engineering"], "admin")
    skills.relate("course", "Kimpalan", ["nursing"], "ai")
    assert skills.related() == [{"kind": "course", "name": "Kimpalan", "fields": ["civil_engineering"], "method": "admin"}]
    second = skills.start(None)
    skills.finish(second, [SkillProgramme("Kimpalan", 2, ("MC-1",), 3)])
    assert (skills.latest()["added"], skills.latest()["removed"]) == (0, 1)
    third = skills.start(None)
    skills.fail(third, "x")
    assert skills.count() == 1 and skills.latest()["status"] == "failed" and skills.read_at()
    pool.close()


def test_names_in_capitals_are_made_readable_and_spelt_alike_at_every_level():
    assert readable("OPERASI PEMESINAN CNC DAN 3D") == "Operasi Pemesinan CNC dan 3D"
    assert readable("PEMBAIKAN KENDERAAN ELEKTRIK BATERI (BEV)") == "Pembaikan Kenderaan Elektrik Bateri (BEV)"
    assert readable("Fabrikasi Paip(Minyak & Gas)") == "Fabrikasi Paip (Minyak & Gas)"
    rows = [OfferedProgramme("OPERASI PEMESINAN", "A", 2, "K1", "P"), OfferedProgramme("OPERASI PEMESINAN", "A", 2, "K2", "P"), OfferedProgramme("Operasi Pemesinan", "B", 3, "K1", "P")]
    assert [(p.name, p.level) for p in programmes(rows)] == [("Operasi Pemesinan", 2), ("Operasi Pemesinan", 3)]
