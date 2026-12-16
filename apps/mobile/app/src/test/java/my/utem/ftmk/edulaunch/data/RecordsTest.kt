package my.utem.ftmk.edulaunch.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RecordsTest {
    private val bm = Subject("a", "Bahasa Melayu", "Malay Language", emptyList(), "spm", "core", true)
    private val sejarah = Subject("b", "Sejarah", "History", emptyList(), "spm", "core", true)
    private val fizik = Subject("c", "Fizik", "Physics", listOf("Physics"), "spm", "science", false)
    private val subjects = listOf(fizik, sejarah, bm)

    @Test
    fun `reads the current record and the empty answer`() {
        val record = parseCurrentRecord(
            """{"record":{"id":"6b1f0000-0000-4000-8000-000000000001","qualification":"school","kind":"school","examYear":2026,"formLevel":3,
            "cgpa":null,"subjects":[{"subjectId":"a","grade":"A","customName":null},{"subjectId":"d","grade":"B","customName":"Tasawwuf"}],
            "status":"confirmed"}}""",
        )!!
        assertEquals(2026, record.examYear)
        assertEquals(3, record.formLevel)
        assertEquals(SubjectGrade("d", "B", "Tasawwuf"), record.subjects[1])
        assertTrue(record.confirmed)
        assertNull(parseCurrentRecord("""{"record":null}"""))
    }

    @Test
    fun `the save body matches SaveRecordBody`() {
        val body = RecordSave("spm", "target", 2026, 5, listOf(SubjectGrade("a", "A+"))).toJson()
        assertEquals(
            Json.parseToJsonElement(
                """{"qualification":"spm","kind":"target","examYear":2026,"formLevel":5,"subjects":[{"subjectId":"a","grade":"A+","customName":null}]}""",
            ),
            body,
        )
        assertFalse("formLevel" in RecordSave("spm", "actual", 2025, null, emptyList()).toJson())
    }

    @Test
    fun `form tabs go back one year per form`() {
        assertEquals(listOf(FormYear(3, 2026), FormYear(2, 2025), FormYear(1, 2024)), ResultsForm.SCHOOL.formYears(3, 2026))
        assertEquals(listOf(FormYear(1, 2026)), ResultsForm.SCHOOL.formYears(null, 2026))
        assertEquals(listOf(FormYear(5, 2026), FormYear(4, 2025)), ResultsForm.TARGET.formYears(5, 2026))
        assertEquals(listOf(FormYear(4, 2026)), ResultsForm.TARGET.formYears(4, 2026))
        assertEquals(listOf(2026, 2025, 2024, 2023, 2022, 2021), examYears(2026))
    }

    @Test
    fun `new forms start with the compulsory subjects, sorted by name`() {
        assertEquals(listOf(SubjectGrade("a", ""), SubjectGrade("b", "")), startingRows(subjects) { it.name })
        val rows = listOf(SubjectGrade("x", "A", "Tasawwuf"), SubjectGrade("c", "A"), SubjectGrade("b", "B"))
        assertEquals(listOf("b", "c", "x"), sortRows(rows, subjects) { it.name }.map { it.subjectId })
    }

    @Test
    fun `checks the table before saving`() {
        val graded = listOf(SubjectGrade("a", "A"))
        assertNull(ResultsForm.ACTUAL.problemWith(graded, null))
        assertEquals(RecordProblem.YEAR_REQUIRED, ResultsForm.SCHOOL.problemWith(graded, null))
        assertEquals(RecordProblem.NO_SUBJECTS, ResultsForm.TARGET.problemWith(emptyList(), 2026))
        assertEquals(RecordProblem.MISSING_GRADE, ResultsForm.TARGET.problemWith(listOf(SubjectGrade("a", "")), 2026))
        // A+ is an SPM grade, not a school one.
        assertEquals(RecordProblem.MISSING_GRADE, ResultsForm.SCHOOL.problemWith(listOf(SubjectGrade("a", "A+")), 2026))
    }

    @Test
    fun `reads the subject list`() {
        val list = parseSubjects(
            """[{"id":"353fe970-369a-57c4-a65d-9af468117aee","name":"Bahasa Arab","nameEn":"Arabic Language","aliases":["Arab"],
            "qualification":"spm","category":"language","isMandatory":false}]""",
        )
        assertEquals("Arabic Language", list.single().label(english = true))
        assertEquals("Bahasa Arab", list.single().label(english = false))
        assertEquals(listOf("Arab"), list.single().aliases)
    }

    private fun input(q: String, cgpa: String = "3.42", rows: List<SubjectGrade> = emptyList()) = HigherInput(
        qualification = q, examYear = 2025, cgpa = cgpa, muetBand = 4.5, stream = null, level = null, fieldId = "f",
        customFieldName = null, necCode = null, programmeName = "  Diploma   Sains Komputer ", semesters = emptyList(), rows = rows,
    )

    @Test
    fun `a diploma needs a CGPA from 0 to 4 and keeps its programme`() {
        assertEquals(RecordProblem.CGPA_REQUIRED, input("diploma", cgpa = " ").check().second)
        assertEquals(RecordProblem.CGPA_INVALID, input("diploma", cgpa = "4.5").check().second)
        assertEquals(RecordProblem.YEAR_REQUIRED, input("diploma").copy(examYear = null).check().second)
        val body = input("diploma", cgpa = "3,4").check().first!!
        assertEquals(3.4, body.details.cgpa!!, 0.0)
        assertEquals("Diploma Sains Komputer", body.details.programmeName)
        assertEquals("f", body.details.fieldId)
        assertEquals(4.5, body.details.muetBand!!, 0.0)
        assertEquals("actual", body.kind)
    }

    @Test
    fun `STPM needs graded subjects, matriculation drops ungraded ones`() {
        assertEquals(RecordProblem.NO_SUBJECTS, input("stpm").check().second)
        assertEquals(RecordProblem.MISSING_GRADE, input("stpm", rows = listOf(SubjectGrade("a", "A+"))).check().second)
        assertNull(input("stpm", rows = listOf(SubjectGrade("a", "B-"))).check().second)

        val matric = input("matriculation", rows = listOf(SubjectGrade("a", "A"), SubjectGrade("b", ""))).copy(stream = "science_2", semesters = listOf("3.5", "", ""))
        val body = matric.check().first!!
        assertEquals(listOf(SubjectGrade("a", "A")), body.subjects)
        assertEquals(listOf(3.5), body.details.semesterGpas)
        assertNull(body.details.programmeName) // matriculation has a stream, not a programme
        assertEquals(RecordProblem.STREAM_REQUIRED, matric.copy(stream = null).check().second)
        assertEquals(RecordProblem.SEMESTER_INVALID, matric.copy(semesters = listOf("5")).check().second)
    }

    @Test
    fun `SKM and DKM need their level, A-Level has no CGPA`() {
        assertEquals(RecordProblem.LEVEL_REQUIRED, input("dkm").check().second)
        assertEquals(5, input("dkm").copy(level = 5).check().first!!.details.qualificationLevel)
        assertNull(input("a_level", cgpa = "", rows = listOf(SubjectGrade("a", "A*"))).check().first!!.details.cgpa)
    }

    @Test
    fun `a matriculation stream lists its subjects and keeps grades`() {
        val math = Subject("m", "Matematik (Matrikulasi)", "Mathematics (Matriculation)", emptyList(), "matriculation", "science", false)
        val cs = Subject("cs", "Sains Komputer (Matrikulasi)", null, emptyList(), "matriculation", "science", false)
        val other = SubjectGrade("x", "B")
        val rows = rowsForStream("science_2", listOf(math, cs), listOf(SubjectGrade("m", "A"), other, SubjectGrade("y", "")))
        assertEquals(listOf(SubjectGrade("m", "A"), SubjectGrade("cs", ""), other), rows)
    }

    @Test
    fun `the higher save body and record carry the details`() {
        val body = input("diploma").check().first!!.toJson()
        assertEquals(Json.parseToJsonElement("3.42"), body["cgpa"])
        assertEquals(Json.parseToJsonElement("null"), body["semesterGpas"])
        val record = parseRecord(Json.parseToJsonElement(
            """{"id":"r","qualification":"diploma","kind":"actual","examYear":2025,"cgpa":3.42,"muetBand":5.5,"fieldId":"f",
            "programmeName":"Diploma Sains Komputer","semesterGpas":[3.1,null],"subjects":[],"status":"confirmed"}""",
        ).jsonObject)
        assertEquals(5.5, record.details.muetBand!!, 0.0)
        assertEquals(listOf(3.1, null), record.details.semesterGpas)
        assertEquals(Gpa.Invalid, parseGpa("3.456"))
    }
}
