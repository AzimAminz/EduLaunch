package my.utem.ftmk.edulaunch.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The same cases as the website's merit.spec.ts and compare.spec.ts, worked out by hand from the official formula. */
class MeritTest {
    private fun universal(bm: String, bi: String, mt: String, sj: String) =
        listOf(SpmResult("Bahasa Melayu", bm), SpmResult("Bahasa Inggeris", bi), SpmResult("Matematik", mt), SpmResult("Sejarah", sj))
    private fun names(part: MeritPart) = part.subjects.map { it.subject }

    @Test
    fun `gives 100 for straight A+ with full co-curricular marks`() {
        val m = spmMerit(universal("A+", "A+", "A+", "A+") + listOf("Biologi", "Kimia", "Fizik", "Pendidikan Islam").map { SpmResult(it, "A+") }, SpmStream.STEM_A, 10.0)
        assertEquals(listOf(40.0, 30.0, 10.0, 90.0, 100.0), listOf(m.universal.mark, m.pack.mark, m.additional.mark, m.academic, m.merit))
    }

    @Test
    fun `counts the best two sciences as the package and the next best two as additional`() {
        val m = spmMerit(universal("A", "B+", "A-", "B") + listOf(
            SpmResult("Biologi", "A"), SpmResult("Kimia", "B+"), SpmResult("Fizik", "B"), SpmResult("Pendidikan Islam", "A"), SpmResult("Pendidikan Seni Visual", "C"),
        ), SpmStream.STEM_A, 8.0)
        assertEquals(listOf("Biologi", "Kimia"), names(m.pack))
        assertEquals(listOf("Pendidikan Islam", "Fizik"), names(m.additional))
        assertEquals(listOf(28.89, 23.33, 7.22), listOf(m.universal.mark, m.pack.mark, m.additional.mark))
        assertEquals(66.875, m.academic, 0.01)
        assertEquals(74.875, m.merit, 0.01)
    }

    @Test
    fun `counts one package subject out of 18 for STEM C`() {
        val m = spmMerit(universal("B", "C+", "B", "A") + listOf(
            SpmResult("Pengajian Kejuruteraan Mekanikal", "A-"), SpmResult("Pendidikan Moral", "B+"), SpmResult("Sains", "C"),
        ), SpmStream.STEM_C, 7.0)
        assertEquals(23.33, m.pack.mark, 0.0)
        assertEquals(5.0, m.additional.mark, 0.0)
        assertEquals(59.375, m.academic, 0.01)
        assertEquals(66.375, m.merit, 0.01)
    }

    @Test
    fun `scores a missing universal subject as zero and names it`() {
        val m = spmMerit(listOf("Bahasa Melayu", "Bahasa Inggeris", "Matematik", "Biologi", "Kimia", "Fizik", "Sains").map { SpmResult(it, "A") }, SpmStream.STEM_A, 10.0)
        assertEquals(listOf("SEJARAH"), m.missing)
        assertEquals(80.0, m.merit, 0.0)
    }

    @Test
    fun `treats a fail as zero and never lets co-curricular marks pass 10`() {
        val m = spmMerit(universal("G", "G", "G", "G"), SpmStream.HUMANITIES, 25.0)
        assertEquals(10.0, m.merit, 0.0)
    }

    @Test
    fun `knows our subject names when the calculator spells them differently`() {
        assertEquals(SpmSubjectType.KB, spmMeritSubject("Bahasa Arab")?.type)
        assertEquals(SpmSubjectType.KP, spmMeritSubject("Pendidikan Al-Quran dan As-Sunnah")?.type)
        assertEquals(SpmSubjectType.KP, spmMeritSubject("Pendidikan Syariah Islamiah")?.type)
        assertEquals(SpmSubjectType.PA, spmMeritSubject("Matematik Tambahan")?.type)
        assertNull(spmMeritSubject("Bahasa Melayu"))
    }

    @Test
    fun `suggests a stream from the subjects taken`() {
        fun suggest(vararg s: String) = suggestSpmStream(s.map { SpmResult(it, "A") })
        assertEquals(SpmStream.STEM_A, suggest("Biologi", "Kimia"))
        assertEquals(SpmStream.STEM_B, suggest("Fizik", "Sains Komputer"))
        assertEquals(SpmStream.STEM_C, suggest("Pembuatan Perabot"))
        assertEquals(SpmStream.HUMANITIES, suggest("Ekonomi"))
    }

    @Test
    fun `works out CGPA and diploma merits`() {
        assertEquals(CgpaMerit(78.75, 9.0, 87.75), cgpaMerit(3.5, 9.0))
        assertEquals(100.0, cgpaMerit(5.0, 12.0).merit, 0.0)
        assertEquals(91.75, diplomaMerit(3.67), 0.0)
        assertEquals(0.0, diplomaMerit(0.0), 0.0)
    }

    @Test
    fun `compares only merits of the same group of candidates`() {
        fun against(mode: MeritMode, merit: Double, routes: List<String>, average: Double?) =
            compareMerit(StudentMerit(mode, merit), routes, average?.let { AverageMerit(2026, it) })
        assertEquals(Standing(Level.HIGH, 90.0, 85.5, 4.5, 2026), against(MeritMode.SPM, 90.0, listOf("spm"), 85.5))
        assertEquals(Level.MEDIUM, against(MeritMode.SPM, 84.0, listOf("spm"), 85.5)?.chance)
        assertEquals(Level.HIGH, against(MeritMode.CGPA, 93.0, listOf("stpm"), 90.0)?.chance)
        assertEquals(Level.MEDIUM, against(MeritMode.CGPA, 88.0, listOf("stpm"), 90.0)?.chance)
        assertEquals(Level.LOW, against(MeritMode.CGPA, 87.99, listOf("stpm"), 90.0)?.chance)
        assertNull(against(MeritMode.CGPA, 95.0, listOf("spm"), 85.0))
        assertNull(against(MeritMode.SPM, 95.0, listOf("stpm"), 85.0))
        assertNull(against(MeritMode.SPM, 90.0, listOf("spm"), null))
        assertNull(against(MeritMode.SPM, 90.0, emptyList(), 85.0))
    }

    private fun subject(id: String, name: String) = Subject(id, name, null, emptyList(), "spm", "core", false)
    private val subjects = listOf(subject("bm", "Bahasa Melayu"), subject("bio", "Biologi"))
    private fun record(kind: String, grade: String) = AcademicRecord(kind, "spm", kind, 2026, null, listOf(SubjectGrade("bm", grade)), true)
    private fun inputs(me: Me, records: List<AcademicRecord>) = meritInputs(me, records, subjects, 10.0) { it.name }

    @Test
    fun `starts from targets in Form 4 and 5, and from real results after SPM`() {
        val records = listOf(record("actual", "B"), record("target", "A"))
        assertEquals(MeritBasis.TARGET to "A", inputs(Me("form4_5"), records).let { it.basis to it.subjects.single().second })
        assertEquals(MeritBasis.ACTUAL to "B", inputs(Me("after_spm"), records).let { it.basis to it.subjects.single().second })
        assertEquals(MeritBasis.TARGET, inputs(Me("after_spm"), records.drop(1)).basis)
        assertEquals(MeritBasis.NONE, inputs(Me("after_spm"), emptyList()).basis)
        assertNull(inputs(Me("after_spm"), emptyList()).merit())
    }

    @Test
    fun `uses the CGPA after a diploma or pre-university`() {
        val diploma = AcademicRecord("d", "diploma", "actual", 2026, null, emptyList(), true, HigherDetails(cgpa = 3.5, programmeName = "Diploma Sains Komputer"))
        val i = inputs(Me("after_preu", higherQualification = "diploma"), listOf(diploma))
        assertEquals(StudentMerit(MeritMode.DIPLOMA, 87.5), i.merit())
        assertEquals("Diploma Sains Komputer", i.priorName)
        assertEquals(MeritBasis.NONE, inputs(Me("after_preu", higherQualification = "stpm"), listOf(diploma)).basis)
    }
}
