package my.utem.ftmk.edulaunch.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same cases as the website's slip.spec.ts, so both match a slip alike. */
class SlipTest {
    private fun subject(id: String, name: String) = Subject(id, name, null, emptyList(), "spm", "core", false)
    private val subjects = listOf(subject("bm", "Bahasa Melayu"), subject("sej", "Sejarah"), subject("am", "Matematik Tambahan"), subject("bio", "Biologi"))
    private fun row(code: String, name: String, grade: String?, confidence: Double = 0.99) = SlipRow(code, name, grade, confidence)

    @Test
    fun `reads the answer of the content service`() {
        val reading = parseSlipReading(
            """{"source":"ocr","examYear":2025,"rows":[{"code":"1103","name":"BAHASA MELAYU","grade":"A+","confidence":0.97},
            {"code":"","name":"SEJARAH","grade":null,"confidence":1}]}""",
        )
        assertEquals(SlipReading(2025, listOf(row("1103", "BAHASA MELAYU", "A+", 0.97), row("", "SEJARAH", null, 1.0))), reading)
        assertEquals(SlipReading(null, emptyList()), parseSlipReading("""{"source":"text","examYear":null,"rows":[]}"""))
    }

    @Test
    fun `finds subjects by code with nothing to check on a clean reading`() {
        val rows = matchSlipRows(listOf(row("1103", "BAHASA MELAYU", "A"), row("3472", "MATEMATIK TAMBAHAN", "B+")), subjects)
        assertEquals(listOf(SubjectGrade("bm", "A"), SubjectGrade("am", "B+")), rows.map { it.grade })
        assertTrue(rows.all { it.flags.isEmpty() })
    }

    @Test
    fun `trusts the code over a misread name but flags it`() {
        val r = matchSlipRows(listOf(row("4551", "B1OL0", "C")), subjects).single()
        assertEquals(SubjectGrade("bio", "C"), r.grade)
        assertEquals(listOf(SlipFlag.NAME_DIFFERS), r.flags)
        assertEquals("B1OL0", r.readAs)
    }

    @Test
    fun `leaves a grade off the scale empty and flags an unsure reading`() {
        val rows = matchSlipRows(listOf(row("3472", "MATEMATIK TAMBAHAN 8", null, 0.66), row("1249", "SEJARAH", "TH")), subjects)
        assertEquals(listOf("", ""), rows.map { it.grade.grade })
        assertEquals(listOf(SlipFlag.LOW_CONFIDENCE, SlipFlag.NO_GRADE), rows[0].flags)
        assertEquals(listOf(SlipFlag.NO_GRADE), rows[1].flags)
    }

    @Test
    fun `keeps a subject outside our list under its official name`() {
        val r = matchSlipRows(listOf(row("2280", "GEOGRAFI", "A")), subjects).single()
        assertEquals("Geografi", r.grade.customName)
        assertEquals(listOf(SlipFlag.NOT_IN_LIST), r.flags)
    }

    @Test
    fun `flags an unknown code and does not repeat a subject`() {
        val r = matchSlipRows(listOf(row("9999", "SEJARAH", "B"), row("1249", "SEJARAH", "B")), subjects).single()
        assertEquals(listOf(SlipFlag.UNKNOWN_CODE), r.flags)
    }

    @Test
    fun `without codes, finds subjects by name and drops other lines`() {
        val rows = matchSlipRows(listOf(row("", "BAHASA MELAYU", "A-"), row("", "BIOLOG1", "B"), row("", "GURU KELAS", "A")), subjects)
        assertEquals(listOf("bm", "bio"), rows.map { it.grade.subjectId })
        assertEquals(listOf(emptyList(), listOf(SlipFlag.NAME_DIFFERS)), rows.map { it.flags })
    }

    @Test
    fun `scores alike names high and different names low`() {
        assertEquals(1.0, similarity("BAHASA MELAYU", "Bahasa Melayu"), 0.0)
        assertTrue(similarity("BAHASA MELAYV", "BAHASA MELAYU") > 0.9)
        assertTrue(similarity("FIZIK", "SEJARAH") < 0.4)
    }
}
