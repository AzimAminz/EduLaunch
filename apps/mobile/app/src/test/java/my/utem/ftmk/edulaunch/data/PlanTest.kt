package my.utem.ftmk.edulaunch.data

import java.util.Calendar
import my.utem.ftmk.edulaunch.home.ageOf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlanTest {
    private fun item(id: String, level: String, score: Int, eligibility: Eligibility = Eligibility.ELIGIBLE, continuity: Double? = null, fit: Double? = null) = Recommendation(
        id, id, eligibility, score, false, false, null, level, 6, listOf("spm"), null,
        fit?.let { InterestMatch(it, Level.HIGH, emptyList(), null, null) },
        continuity?.let { Continuity(it, "same", null, "diploma", null) }, emptyList(), emptyList(), emptyList(),
    )

    @Test
    fun `routes open from each level, and the route of each study level`() {
        assertEquals(listOf("foundation", "matriculation", "stpm", "diploma", "tvet"), Route.forLevel("after_spm"))
        assertEquals(listOf("diploma"), Route.forLevel("after_certificate"))
        assertEquals(listOf("degree"), Route.forLevel("after_preu"))
        assertTrue(Route.forLevel("form1_3").isEmpty())
        assertEquals("tvet", Route.ofLevel("skills"))
        assertEquals("tvet", Route.ofLevel("certificate"))
        assertEquals("degree", Route.ofLevel("degree"))
        assertNull(Route.ofLevel("phd"))
    }

    @Test
    fun `reachable programmes - eligible first, then the best match, never not-yet`() {
        val items = listOf(
            item("a", "diploma", 90, Eligibility.ALMOST),
            item("b", "diploma", 70),
            item("c", "diploma", 99, Eligibility.NOT_YET),
            item("d", "foundation", 95),
            item("e", "diploma", 80),
        )
        assertEquals(listOf("e", "b", "a"), reachable(items, "diploma").map { it.programmeId })
    }

    @Test
    fun `degrees after a diploma - eligible, then the best continuation`() {
        val items = listOf(item("a", "degree", 90, continuity = 0.2), item("b", "degree", 60, continuity = 0.9), item("c", "degree", 99, Eligibility.ALMOST, 1.0))
        assertEquals(listOf("b", "a", "c"), degreeOptions(items).map { it.programmeId })
    }

    @Test
    fun `Form 4 streams by interest match`() {
        val items = listOf(item("s1", "form4_stream", 50, fit = 0.3), item("s2", "form4_stream", 50, fit = 0.9), item("s3", "form4_stream", 50), item("x", "diploma", 99))
        assertEquals(listOf("s2", "s1", "s3"), streamOptions(items).map { it.programmeId })
    }

    @Test
    fun `diploma holders and their diploma result`() {
        assertTrue(isDiplomaHolder("after_preu", "dvm"))
        assertFalse(isDiplomaHolder("after_preu", "stpm"))
        assertFalse(isDiplomaHolder("after_spm", "diploma"))
        val draft = AcademicRecord("d1", "diploma", "actual", 2025, null, emptyList(), confirmed = false)
        val confirmed = AcademicRecord("d2", "diploma", "actual", 2024, null, emptyList(), confirmed = true)
        assertEquals("d2", diplomaRecord(listOf(draft, confirmed))?.id)
        assertNull(diplomaRecord(listOf(AcademicRecord("s", "spm", "actual", 2022, null, emptyList(), true))))
    }

    @Test
    fun `starting salaries - diploma careers, ranges and the same careers compared`() {
        val a = CareerGroup("1", "Juruteknik", null, false, listOf("Diploma" to 2000.0, "Ijazah Sarjana Muda" to 3000.0), emptyList())
        val b = CareerGroup("2", "Jurutera", null, true, listOf("Ijazah Sarjana Muda" to 3500.0), emptyList())
        val c = CareerGroup("3", "Penyelia", null, false, listOf("Diploma" to 2400.0), emptyList())
        assertEquals(listOf(a, c), diplomaCareers(listOf(a, b, c)))
        assertEquals(listOf(b), diplomaCareers(listOf(b))) // none lists a diploma salary: all of them
        assertEquals(PayRange(2000.0, 2400.0), salaryRange(listOf(a, b, c), degree = false))
        assertEquals(PayRange(2000.0, 2000.0) to PayRange(3000.0, 3000.0), payCompared(listOf(a, b, c)))
        assertNull(payCompared(listOf(b, c)))
    }

    @Test
    fun `careers under a programme - its own list first, then MASCO, no title twice, at most four`() {
        val g1 = CareerGroup("1", "Pengaturcara", "Programmer", false, emptyList(), emptyList())
        val g2 = CareerGroup("2", "Juruanalisis Sistem", "Systems analyst", false, emptyList(), emptyList())
        val options = programmeCareers("degree", listOf("Pengaturcara", "Pentadbir Rangkaian"), listOf(g1, g2), english = true)
        assertEquals(listOf("Pengaturcara", "Pentadbir Rangkaian", "Juruanalisis Sistem"), options.map { it.title })
        assertEquals("Systems analyst", options.last().shownTitle)
        assertEquals(4, programmeCareers("degree", listOf("a", "b", "c", "d", "e"), listOf(g1), english = false).size)
    }

    @Test
    fun `short programme names drop the words every programme shares`() {
        assertEquals("Sains Komputer (Keselamatan Komputer)", shortProgrammeName("Ijazah Sarjana Muda Sains Komputer (Keselamatan Komputer) dengan Kepujian"))
        assertEquals("Kejuruteraan Elektrik", shortProgrammeName("Diploma Kejuruteraan Elektrik"))
        assertEquals("Diploma", shortProgrammeName("Diploma"))
        assertEquals("Accounting", shortProgrammeName("Diploma in Accounting"))
        assertEquals("Science", shortProgrammeName("Foundation in Science"))
    }

    @Test
    fun `reads and sends the saved plan`() {
        val plan = parsePlan("""{"steps":[{"type":"route","programId":null,"label":"diploma"},{"type":"programme","programId":"p","label":"Diploma IT"},{"type":"career","programId":null,"label":"Juruteknik"}]}""")
        assertEquals("diploma", plan.route)
        assertEquals("p", plan.programme?.programmeId)
        assertEquals("Juruteknik", plan.career)
        assertEquals(
            """{"steps":[{"type":"route","label":"diploma"},{"type":"programme","label":"Diploma IT","programId":"p"}]}""",
            planBody(listOf(PlanStep("route", "diploma"), PlanStep("programme", "Diploma IT", "p"))).toString(),
        )
    }

    @Test
    fun `reads careers for a field`() {
        val careers = parseCareers("""{"match":"exact","release":null,"groups":[{"code":"2512","title":"Pembangun perisian","titleEn":"Software developers","critical":true,
            "salaries":[{"qualification":"Ijazah","amount":3200}],"occupations":[{"code":"2512-01","title":"Pengaturcara","titleEn":"Programmer","tvet":false}]}]}""")
        val g = careers.groups.single()
        assertTrue(g.critical)
        assertEquals(3200.0, g.salaryFor(degree = true))
        assertNull(g.salaryFor(degree = false))
        assertEquals("Programmer", g.occupations.single().second)
    }

    @Test
    fun `age from a date of birth`() {
        val today = Calendar.getInstance().apply { set(2026, Calendar.DECEMBER, 18) }
        assertEquals(16, ageOf("2009-12-19", today)) // turns 17 tomorrow
        assertEquals(18, ageOf("2008-12-18", today))
        assertEquals(0, ageOf("not a date", today))
    }

    @Test
    fun `reads settings details and notice choices`() {
        assertEquals(Details("SMK Bukit", "2009-05-01", null), parseDetails("""{"schoolName":"SMK Bukit","dateOfBirth":"2009-05-01","parentConsentAt":null}"""))
        assertEquals(NoticePrefs(requirementChanges = false, resultReleases = true), parseNoticePrefs("""{"requirementChanges":false}"""))
    }
}
