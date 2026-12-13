from content_service.domain.prospectus import (
    ProspectusProgramme,
    candidate_pages,
    checked,
    dedupe,
    level_of,
    parse_answer,
    semesters_from,
)

PAGE = """FAKULTI SAINS KOMPUTER
Diploma Sains Komputer   Tempoh: 3 tahun
Sarjana Muda Sains Komputer (Kejuruteraan Perisian) dengan Kepujian   4 tahun
Sarjana Sains Komputer   1.5 tahun"""


def test_level_comes_from_the_name():
    assert level_of("Sarjana Muda Sains Komputer") == "degree"
    assert level_of("Bachelor of Science (Hons)") == "degree"
    assert level_of("Diploma Kejuruteraan Elektrik") == "diploma"
    assert level_of("Asasi Sains") == "foundation"
    assert level_of("Sijil Kemahiran Malaysia") == "certificate"
    assert level_of("Sarjana Sains Komputer") is None
    assert level_of("Fakulti Sains Komputer") is None


def test_candidate_pages_name_a_level():
    assert candidate_pages(["Kata alu-aluan Naib Canselor", PAGE, "Peta kampus"]) == [1]


def test_parse_answer_reads_fenced_json_and_ignores_rubbish():
    raw = '```json\n{"programmes": [{"name": "Diploma Sains Komputer", "duration": "3 tahun", "quote": "x"}]}\n```'
    assert parse_answer(raw)[0]["name"] == "Diploma Sains Komputer"
    assert parse_answer("Maaf, saya tidak pasti") == []
    assert parse_answer('{"programmes": "none"}') == []


def test_duration_needs_the_same_number_in_the_quote():
    assert semesters_from("3 tahun", "Diploma Sains Komputer   Tempoh: 3 tahun") == 6
    assert semesters_from("8 semester", "Sarjana Muda X 8 semester") == 8
    assert semesters_from("4 tahun", "Diploma Sains Komputer   Tempoh: 3 tahun") is None
    assert semesters_from("", "anything") is None


def test_checked_keeps_only_quoted_programmes():
    items = [
        {"name": "Diploma Sains Komputer", "duration": "3 tahun", "quote": "Diploma Sains Komputer   Tempoh: 3 tahun"},
        # Invented: the quote is not on the page.
        {"name": "Diploma Multimedia", "duration": None, "quote": "Diploma Multimedia 3 tahun"},
        # The name is not in its quote.
        {"name": "Diploma Perakaunan", "duration": None, "quote": "Diploma Sains Komputer"},
        # Postgraduate: no level for school leavers.
        {"name": "Sarjana Sains Komputer", "duration": "1.5 tahun", "quote": "Sarjana Sains Komputer   1.5 tahun"},
        {
            "name": "Sarjana Muda Sains Komputer (Kejuruteraan Perisian) dengan Kepujian",
            "duration": "4 tahun",
            "quote": "Sarjana Muda Sains Komputer (Kejuruteraan Perisian) dengan Kepujian   4 tahun",
        },
    ]
    kept = checked(items, PAGE, 12)
    assert [(p.name, p.level, p.duration_semesters, p.page) for p in kept] == [
        ("Diploma Sains Komputer", "diploma", 6, 12),
        ("Sarjana Muda Sains Komputer (Kejuruteraan Perisian) dengan Kepujian", "degree", 8, 12),
    ]


def test_dedupe_keeps_one_row_preferring_a_duration():
    a = ProspectusProgramme("Diploma Sains Komputer", "diploma", None, 3, "q")
    b = ProspectusProgramme("Diploma  sains komputer", "diploma", 6, 9, "q2")
    assert dedupe([a, b]) == [b]
