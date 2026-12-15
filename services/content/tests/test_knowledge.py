from content_service.domain.knowledge import (
    Passage,
    build_messages,
    career_chunk,
    check_citations,
    fuse,
    programme_chunks,
)

PROGRAMME = {
    "id": "p1",
    "name": "Diploma Sains Komputer",
    "studyLevel": "diploma",
    "durationSemesters": 6,
    "necCode": "0613",
    "entryRoutes": ["spm"],
    "averageMerit": {"intakeYear": 2026, "value": 84.9},
    "details": {
        "faculty": "FTMK",
        "campuses": ["Kampus Induk"],
        "careers": ["Pengaturcara"],
        "sourceUrl": "https://online.mohe.gov.my/epanduan/x",
        "hasInterview": False,
    },
}
REQUIREMENTS = [
    {
        "entryRoute": "spm",
        "sourceCategory": "spm:A",
        "rules": [
            {"officialText": "Kepujian Bahasa Melayu.", "position": 0},
            {"officialText": "Lulus Sejarah.", "position": 1},
            {"officialText": None, "position": 2},
        ],
    }
]


def test_programme_facts_and_requirements_become_passages_with_their_source():
    chunks = programme_chunks(PROGRAMME, "UTeM", "Sains Komputer", REQUIREMENTS)
    assert [c.part for c in chunks] == [0, 1]
    assert "Institusi: UTeM" in chunks[0].text and "Purata merit calon yang ditawarkan (2026): 84.9" in chunks[0].text
    assert "- Kepujian Bahasa Melayu." in chunks[1].text and "laluan lepasan SPM" in chunks[1].text
    assert chunks[0].url == "/teroka/p1" and chunks[0].official_url.startswith("https://online.mohe.gov.my")


def test_a_programme_without_requirements_has_its_facts_only():
    assert len(programme_chunks(PROGRAMME, None, None, [])) == 1


def test_career_passage_has_salary_guide_and_fields():
    unit = {
        "code": "2512",
        "title": "Pembangun Perisian",
        "titleEn": "Software Developers",
        "critical": True,
        "salaries": [{"qualification": "Ijazah", "amount": 3100}],
        "occupations": [{"title": "Pengaturcara", "nec": ["0613"]}],
    }
    c = career_chunk(unit, "MASCO 2020")
    assert "Ijazah RM 3,100" in c.text and "0613" in c.text and "kritikal" in c.text
    assert c.url == "https://emasco.mohr.gov.my/masco/2512"


def test_fusion_favours_ids_found_by_both_searches():
    assert fuse(["a", "b", "c"], ["c", "d"])[0] == "c"


def test_messages_number_the_sources_and_follow_the_language():
    p = [Passage(1, "programme", "p1", "Diploma", "/teroka/p1", None, "Tempoh: 6 semester")]
    m = build_messages("Berapa lama?", "ms", p)
    assert "[1] Diploma" in m[1]["content"] and "Bahasa Melayu" in m[0]["content"]
    assert "English" in build_messages("How long?", "en", p)[0]["content"]


def test_citations_to_missing_sources_are_dropped():
    p = [Passage(1, "programme", "p1", "A", "/a", None, ""), Passage(2, "programme", "p2", "B", "/b", None, "")]
    text, cited = check_citations("Enam semester [1]. Yuran RM100 [7]. Kampus induk [2][1].", p)
    assert cited == [1, 2]
    assert "[7]" not in text and text.startswith("Enam semester [1].")


def test_institution_lists_its_programmes():
    from content_service.domain.knowledge import institution_chunks

    chunks = institution_chunks(
        "i1",
        "Universiti Teknikal Malaysia Melaka (UTeM)",
        [
            {"name": "Diploma Sains Komputer", "studyLevel": "diploma"},
            {"name": "Sarjana Muda Kejuruteraan Elektrik", "studyLevel": "bachelor"},
        ],
    )
    assert [c.part for c in chunks] == [0]
    assert chunks[0].kind == "institution"
    assert chunks[0].url == "/teroka?institutionId=i1"
    assert chunks[0].text.startswith("Universiti Teknikal Malaysia Melaka (UTeM) menawarkan 2 program")
    assert "1 Diploma" in chunks[0].text


def test_citations_alone_are_not_an_answer():
    from content_service.domain.knowledge import Passage, check_citations

    passages = [Passage(1, "programme", "p", "T", "/teroka/p", None, "x")]
    assert check_citations("[1] [1] [1]", passages)[1] == []
    assert check_citations("[1]. [1]", passages)[1] == []
    assert check_citations("Tempoh pengajian enam semester [1].", passages)[1] == [1]


def test_list_copied_from_sources_gets_their_numbers():
    from content_service.domain.knowledge import Passage, attribute_lists

    ps = [
        Passage(
            1,
            "institution",
            "i",
            "Program di UTeM",
            "/t",
            None,
            "UTeM menawarkan 2 program. Contoh: Diploma Sains Komputer",
        ),
        Passage(2, "programme", "p", "Diploma E-Commerce (UTeM)", "/t", None, "Program: Diploma E-Commerce"),
    ]
    assert (
        attribute_lists("Program di UTeM:\n- Diploma Sains Komputer\n- Diploma E-Commerce", ps)
        == "Program di UTeM:\n- Diploma Sains Komputer [1]\n- Diploma E-Commerce [2]"
    )
    unknown = "Program di UTeM:\n- Diploma Sains Komputer\n- Diploma Perubatan"
    assert attribute_lists(unknown, ps) == unknown
    assert attribute_lists("Ada dua [1].\n- Diploma X", ps) == "Ada dua [1].\n- Diploma X"


def test_questions_about_own_eligibility_are_recognised():
    from content_service.domain.knowledge import asks_about_own_eligibility

    for q in [
        "Adakah saya layak masuk Diploma Sains Komputer?",
        "Boleh ke saya masuk UTeM?",
        "Am I eligible for this diploma?",
        "Can I get into civil engineering?",
    ]:
        assert asks_about_own_eligibility(q), q
    for q in [
        "Apakah syarat kemasukan Diploma Sains Komputer?",
        "Siapa yang layak memohon program ini?",
        "Which programmes does UTeM offer?",
    ]:
        assert not asks_about_own_eligibility(q), q


def test_refusals_are_recognised():
    from content_service.domain.knowledge import is_refusal

    assert is_refusal("Did not find it in EduLaunch's data [1]")
    assert is_refusal("Maaf, maklumat itu tidak ditemui dalam data EduLaunch.")
    assert not is_refusal("Tempoh pengajian 8 semester [1].")


def test_figures_must_be_in_the_cited_source():
    from content_service.domain.knowledge import Passage, verify_numbers

    ps = [
        Passage(1, "programme", "p", "Ijazah", "/t", None, "Tempoh: 8 semester"),
        Passage(2, "programme", "p", "Syarat", "/t", None, "Kepujian BM"),
    ]
    assert verify_numbers("Tempoh 8 semester [1].", [1], ps) == [1]
    assert verify_numbers("Tempoh 8 semester [2].", [2], ps) == [1]
    assert verify_numbers("Tempoh 10 semester [1].", [1], ps) is None
    assert verify_numbers("Perlu kepujian BM [2].", [2], ps) == [2]


def test_figures_match_whole_numbers_only():
    from content_service.domain.knowledge import Passage, verify_numbers

    ps = [
        Passage(1, "institution", "i", "UTM", "/t", None, "UTM menawarkan 56 program"),
        Passage(2, "programme", "p", "D", "/t", None, "Purata merit (2026): 79.36. Tempoh: 6 semester"),
    ]
    assert verify_numbers("Purata merit 79 [2].", [2], ps) is None
    assert verify_numbers("Purata merit 79.36 [2].", [2], ps) == [2]
    assert verify_numbers("Tempoh 6 semester [1], [2].", [1, 2], ps) == [1, 2]
    assert verify_numbers("Tempoh 6 semester [1].", [1], ps) == [2]


def test_the_model_reads_a_bounded_prompt():
    from content_service.domain.knowledge import PROMPT_CHARS, Passage, build_messages

    long = "\n".join(f"- Syarat baris {i} yang agak panjang untuk ujian." for i in range(200))
    ps = [Passage(n, "programme", f"p{n}", f"Program {n}", "/t", None, long) for n in range(1, 9)]
    content = build_messages("Apa syaratnya?", "ms", ps)[1]["content"]
    assert len(content) < PROMPT_CHARS + 600
    assert "[1] Program 1" in content


def test_programme_names_must_be_in_the_sources():
    from content_service.domain.knowledge import Passage, unknown_programme_names

    ps = [
        Passage(
            1,
            "career",
            "4224",
            "Kerjaya: Atendan",
            "/t",
            None,
            "Program dalam EduLaunch dalam bidang ini: Diploma Pengurusan Pelancongan (UiTM)",
        )
    ]
    assert unknown_programme_names("Anda boleh ambil Diploma Pengurusan Pelancongan [1].", ps) == []
    assert unknown_programme_names("Anda boleh ambil Diploma Sains Pengangkutan [1].", ps) == [
        "Diploma Sains Pengangkutan"
    ]
    assert unknown_programme_names("Try the Bachelor of Science in Tourism [1].", ps) != []
    assert unknown_programme_names("UTeM ada 6 diploma [1].", ps) == []
    assert unknown_programme_names("Diploma Pengurusan Pelancongan UiTM ialah 6 semester [1].", ps) == []


def test_career_passage_says_what_is_missing_and_names_fields_and_programmes():
    from content_service.domain.knowledge import career_chunk

    unit = {
        "code": "5111",
        "title": "Atendan Perjalanan",
        "titleEn": None,
        "critical": False,
        "salaries": [],
        "occupations": [{"title": "Pramugari", "nec": ["1015"]}],
    }
    text = career_chunk(unit, "MASCO 2020", {"1015": "Perjalanan, pelancongan dan riadah"}, {}).text
    assert "Perjalanan, pelancongan dan riadah (1015)" in text
    assert "Belum ada program dalam EduLaunch" in text
    assert "tidak menyenaraikan gaji permulaan" in text
    text = career_chunk(unit, "MASCO 2020", {}, {"1015": ["Diploma Pelancongan (UiTM)"]}).text
    assert "Program dalam EduLaunch dalam bidang ini: Diploma Pelancongan (UiTM)" in text


def test_a_missing_fact_must_be_missing_in_the_cited_source():
    from content_service.domain.knowledge import Passage, unsupported_negative

    has = Passage(
        1,
        "career",
        "2512",
        "Kerjaya: Pembangun Perisian",
        "/t",
        None,
        "Panduan gaji permulaan KESUMA: Diploma RM 2,520",
    )
    none = Passage(
        2,
        "career",
        "5111",
        "Kerjaya: Atendan",
        "/t",
        None,
        "KESUMA tidak menyenaraikan gaji permulaan untuk kumpulan ini.",
    )
    assert unsupported_negative("Gaji pembangun perisian tidak disenaraikan [1].", [1], [has, none])
    assert not unsupported_negative("Gaji atendan tidak disenaraikan oleh KESUMA [2].", [2], [has, none])
    assert not unsupported_negative("Gaji permulaan Diploma RM 2,520 [1].", [1], [has, none])
