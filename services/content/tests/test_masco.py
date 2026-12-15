from pathlib import Path

import pytest

from content_service.domain.masco import MascoLayoutChanged, NecField, Salary, level, parse_page

FIXTURES = Path(__file__).parent / "fixtures"


def page(name: str) -> str:
    return (FIXTURES / name).read_text(encoding="utf-8")


def test_levels():
    assert [level(c) for c in ("2", "24", "242", "2425", "2425-07")] == [1, 2, 3, 4, 5]


def test_sub_major_group_lists_its_minor_groups_only():
    p = parse_page(page("emasco_submajor_24.html"), "24")
    assert p.title == "Profesional Perniagaan dan Pentadbiran"
    assert p.children and all(len(c) == 3 and c.startswith("24") for c in p.children)


def test_unit_group_has_titles_occupations_and_starting_salaries():
    p = parse_page(page("emasco_unit_2425.html"), "2425")
    assert p.title == "Profesional Pentadbiran"
    assert p.title_en
    assert p.children == tuple(f"2425-0{n}" for n in range(1, 8))
    assert p.salaries == (Salary("Diploma", 2950), Salary("Ijazah", 3190))
    assert not p.critical


def test_critical_occupation_label():
    p = parse_page(page("emasco_unit_2113.html"), "2113")
    assert p.critical
    assert p.salaries == (Salary("Ijazah", 2960),)


def test_occupation_has_english_title_tvet_label_and_nec_fields():
    p = parse_page(page("emasco_occupation_2425-07.html"), "2425-07")
    assert (p.title, p.title_en) == ("Eksekutif Operasi", "Operation Executive")
    assert p.tvet
    assert p.nec[:2] == (
        NecField("0414", "Pengurusan dan Pentadbiran"),
        NecField("0416", "Kesetiausahaan dan Pengajian Pengurusan Pejabat"),
    )
    assert p.children == ()


def test_a_page_without_the_code_is_refused():
    with pytest.raises(MascoLayoutChanged):
        parse_page("<html></html>", "2425")


def test_icons_between_a_heading_and_its_values_are_ignored():
    raw = page("emasco_unit_2425.html").replace(
        "Panduan Gaji Permulaan\n </a>", 'Panduan Gaji Permulaan <svg class="ml-1"><path d="M1 1"/></svg>\n </a>'
    )
    assert "<svg" in raw
    assert parse_page(raw, "2425").salaries == (Salary("Diploma", 2950), Salary("Ijazah", 3190))
