package my.utem.ftmk.edulaunch.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

// The student's results (academic records in services/profile), and the rules the website follows for them
// (apps/web/lib/profile/records.ts), so a record saved on the phone reads the same on the website.

/** One row of results: an official subject and its grade (typed subjects, saved on the website, keep their name). */
data class SubjectGrade(val subjectId: String, val grade: String, val customName: String? = null)

/** A saved record (AcademicRecord in apps/web/lib/profile/api.ts), the parts the phone shows. */
data class AcademicRecord(
    val id: String,
    val qualification: String,
    val kind: String,
    val examYear: Int?,
    val formLevel: Int?,
    val subjects: List<SubjectGrade>,
    val confirmed: Boolean,
    val details: HigherDetails = HigherDetails(),
)

/** What a pre-university, diploma or certificate record keeps besides subject grades (all empty for SPM). */
data class HigherDetails(
    val cgpa: Double? = null,
    val muetBand: Double? = null,
    val fieldId: String? = null,
    val customFieldName: String? = null,
    val necCode: String? = null,
    val programmeName: String? = null,
    val qualificationLevel: Int? = null,
    val stream: String? = null,
    val semesterGpas: List<Double?>? = null,
)

/** The body of `PUT /api/profile/me/records/current` (SaveRecordBody), for subject grades only. */
data class RecordSave(
    val qualification: String,
    val kind: String,
    val examYear: Int?,
    val formLevel: Int?,
    val subjects: List<SubjectGrade>,
    val details: HigherDetails = HigherDetails(),
)

private val SPM_GRADES = listOf("A+", "A", "A-", "B+", "B", "C+", "C", "D", "E", "G")

/** Which results a level fills in: school grades (Form 1–3), SPM targets (Form 4–5) or actual SPM (after SPM). */
enum class ResultsForm(val qualification: String, val kind: String, val grades: List<String>) {
    SCHOOL("school", "school", listOf("A", "B", "C", "D", "E", "F")),
    TARGET("spm", "target", SPM_GRADES),
    ACTUAL("spm", "actual", SPM_GRADES),
    ;

    /** School grades and SPM targets are kept one record per form, under the calendar year of that form. */
    val perForm get() = this != ACTUAL
}

/** The most subjects one record keeps (MAX_SUBJECTS_PER_RECORD in packages/contracts). */
const val MAX_SUBJECTS = 30

/** A form the student has been in and the year it was: what the year tabs of the website show. */
data class FormYear(val form: Int, val year: Int)

/**
 * One tab per form the student has been in, newest first (formTabsFor): Form 3 this year, Form 2 last year,
 * Form 1 the year before; Form 5 this year and Form 4 last year.
 */
fun ResultsForm.formYears(formYear: Int?, thisYear: Int): List<FormYear> = when (this) {
    ResultsForm.ACTUAL -> emptyList()
    ResultsForm.TARGET -> {
        val current = if (formYear == 5) 5 else 4
        (0 until current - 3).map { FormYear(current - it, thisYear - it) }
    }
    ResultsForm.SCHOOL -> {
        val forms = (formYear ?: 1).coerceIn(1, 3)
        (0 until forms).map { FormYear(forms - it, thisYear - it) }
    }
}

/** Actual SPM may be from any of the past six years. */
fun examYears(thisYear: Int): List<Int> = (0 until 6).map { thisYear - it }

/** Compulsory subjects first, then by name, like a results slip; typed subjects go last (sortRows). */
fun sortRows(rows: List<SubjectGrade>, subjects: List<Subject>, name: (Subject) -> String): List<SubjectGrade> {
    val byId = subjects.associateBy { it.id }
    fun rank(r: SubjectGrade) = if (r.customName != null) 2 else if (byId[r.subjectId]?.isMandatory == true) 0 else 1
    fun label(r: SubjectGrade) = r.customName ?: byId[r.subjectId]?.let(name).orEmpty()
    return rows.sortedWith(compareBy<SubjectGrade>(::rank).thenBy(String.CASE_INSENSITIVE_ORDER, ::label))
}

/** A new form starts with the compulsory subjects, without grades (startingRows). */
fun startingRows(subjects: List<Subject>, name: (Subject) -> String): List<SubjectGrade> =
    sortRows(subjects.filter { it.isMandatory }.map { SubjectGrade(it.id, "") }, subjects, name)

enum class RecordProblem {
    NO_SUBJECTS, TOO_MANY, MISSING_GRADE, YEAR_REQUIRED,
    CGPA_REQUIRED, CGPA_INVALID, LEVEL_REQUIRED, STREAM_REQUIRED, SEMESTER_INVALID,
}

/** What stops the table being saved (parseRecordSubmission), or null when it can be. */
fun ResultsForm.problemWith(rows: List<SubjectGrade>, examYear: Int?): RecordProblem? = when {
    this == ResultsForm.SCHOOL && examYear == null -> RecordProblem.YEAR_REQUIRED
    rows.isEmpty() -> RecordProblem.NO_SUBJECTS
    rows.size > MAX_SUBJECTS -> RecordProblem.TOO_MANY
    rows.any { it.grade !in grades } -> RecordProblem.MISSING_GRADE
    else -> null
}

// ---- Results after SPM (packages/contracts/src/grade-scales.ts, parseHigherSubmission in records.ts) ----

/** Grade scales of the qualifications recorded subject by subject; the others are judged on CGPA. */
val HIGHER_GRADES = mapOf(
    "stpm" to listOf("A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "F"),
    "a_level" to listOf("A*", "A", "B", "C", "D", "E"),
    "matriculation" to listOf("A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "E"),
    "foundation" to listOf("A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "E"),
)

/** MUET bands 1.0 to 5.0 in half bands; 5+ is kept as 5.5. */
val MUET_BANDS = listOf(1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5)

/** Matriculation (KPM) streams and the subjects each takes, by their official names. */
val MATRICULATION_STREAMS = linkedMapOf(
    "science_1" to listOf("Matematik (Matrikulasi)", "Kimia (Matrikulasi)", "Fizik (Matrikulasi)", "Biologi (Matrikulasi)"),
    "science_2" to listOf("Matematik (Matrikulasi)", "Kimia (Matrikulasi)", "Fizik (Matrikulasi)", "Sains Komputer (Matrikulasi)"),
    "science_3" to listOf("Matematik (Matrikulasi)", "Kimia (Matrikulasi)", "Biologi (Matrikulasi)", "Sains Komputer (Matrikulasi)"),
    "engineering" to listOf("Matematik (Matrikulasi)", "Kimia (Matrikulasi)", "Fizik (Matrikulasi)", "Asas Kejuruteraan (Matrikulasi)"),
    "accounting" to listOf("Matematik (Matrikulasi)", "Perakaunan (Matrikulasi)", "Ekonomi (Matrikulasi)", "Pengurusan Perniagaan (Matrikulasi)"),
    "professional_accounting" to listOf("Matematik (Matrikulasi)", "Perakaunan Kewangan (Matrikulasi)", "Perakaunan Pengurusan (Matrikulasi)", "Perakaunan Perniagaan (Matrikulasi)"),
)

const val MAX_SEMESTERS = 8

fun hasCgpa(q: String) = q in setOf("stpm", "matriculation", "foundation", "diploma", "dvm", "dkm", "certificate", "svm")
fun hasProgramme(q: String) = q in setOf("diploma", "dvm", "dkm", "certificate", "svm", "skm", "foundation")
fun hasSemesters(q: String) = q == "matriculation" || q == "foundation"
fun requiresSubjects(q: String) = q == "stpm" || q == "a_level"
/** MQF levels: SKM 1–3; DKM 4 or DLKM 5. Others record none. */
fun qualificationLevelsFor(q: String): List<Int>? = when (q) {
    "skm" -> listOf(1, 2, 3)
    "dkm" -> listOf(4, 5)
    else -> null
}

/** A typed CGPA or GPA: "3.42" or "3,42", 0.00 to 4.00. */
sealed interface Gpa {
    data object Empty : Gpa
    data object Invalid : Gpa
    data class Value(val value: Double) : Gpa
}

fun parseGpa(text: String): Gpa {
    val cleaned = text.trim().replace(',', '.')
    if (cleaned.isEmpty()) return Gpa.Empty
    if (!Regex("""^\d(\.\d{1,2})?$""").matches(cleaned)) return Gpa.Invalid
    val value = cleaned.toDouble()
    return if (value <= 4.0) Gpa.Value(value) else Gpa.Invalid
}

/** The qualification form as typed on the phone. */
data class HigherInput(
    val qualification: String,
    val examYear: Int?,
    val cgpa: String,
    val muetBand: Double?,
    val stream: String?,
    val level: Int?,
    val fieldId: String?,
    val customFieldName: String?,
    val necCode: String?,
    val programmeName: String,
    val semesters: List<String>,
    val rows: List<SubjectGrade>,
)

/** Checks the form like the website does and gives the body to save, or what is wrong. */
fun HigherInput.check(): Pair<RecordSave?, RecordProblem?> {
    fun fail(p: RecordProblem) = null to p
    val q = qualification
    if (examYear == null) return fail(RecordProblem.YEAR_REQUIRED)
    val cgpaValue = if (hasCgpa(q)) {
        when (val c = parseGpa(cgpa)) {
            Gpa.Empty -> return fail(RecordProblem.CGPA_REQUIRED)
            Gpa.Invalid -> return fail(RecordProblem.CGPA_INVALID)
            is Gpa.Value -> c.value
        }
    } else null
    if (q == "matriculation" && stream !in MATRICULATION_STREAMS) return fail(RecordProblem.STREAM_REQUIRED)
    val grades = HIGHER_GRADES[q]
    val subjects = if (grades == null) emptyList() else {
        // Matriculation and foundation grades are optional: rows without a grade are not saved.
        val kept = if (requiresSubjects(q)) rows else rows.filter { it.grade.isNotEmpty() }
        when {
            kept.isEmpty() && requiresSubjects(q) -> return fail(RecordProblem.NO_SUBJECTS)
            kept.size > MAX_SUBJECTS -> return fail(RecordProblem.TOO_MANY)
            kept.any { it.grade !in grades } -> return fail(RecordProblem.MISSING_GRADE)
        }
        kept
    }
    val levels = qualificationLevelsFor(q)
    if (levels != null && level !in levels) return fail(RecordProblem.LEVEL_REQUIRED)
    var gpas: List<Double?>? = null
    if (hasSemesters(q)) {
        val values = semesters.take(MAX_SEMESTERS).map(::parseGpa)
        if (values.any { it == Gpa.Invalid }) return fail(RecordProblem.SEMESTER_INVALID)
        val list = values.map { (it as? Gpa.Value)?.value }.toMutableList()
        while (list.isNotEmpty() && list.last() == null) list.removeAt(list.lastIndex)
        gpas = list.takeIf { it.isNotEmpty() }
    }
    val programme = hasProgramme(q)
    val details = HigherDetails(
        cgpa = cgpaValue,
        muetBand = muetBand?.takeIf { it in MUET_BANDS },
        fieldId = fieldId.takeIf { programme },
        customFieldName = customFieldName?.trim()?.replace(Regex("""\s+"""), " ")?.take(80)?.ifEmpty { null }.takeIf { programme && fieldId == null },
        necCode = necCode?.takeIf { programme && Regex("""^\d{4}$""").matches(it) },
        programmeName = programmeName.trim().replace(Regex("""\s+"""), " ").take(120).ifEmpty { null }.takeIf { programme },
        qualificationLevel = level.takeIf { levels != null },
        stream = stream.takeIf { q == "matriculation" },
        semesterGpas = gpas,
    )
    return RecordSave(q, "actual", examYear, null, subjects, details) to null
}

/** A matriculation stream's subjects (keeping grades already entered), then any other graded subjects. */
fun rowsForStream(stream: String, subjects: List<Subject>, current: List<SubjectGrade>): List<SubjectGrade> {
    val names = MATRICULATION_STREAMS[stream].orEmpty()
    val ids = names.mapNotNull { n -> subjects.find { s -> n == s.name || n == s.nameEn || n in s.aliases }?.id }
    val graded = current.associateBy { it.subjectId }
    return ids.map { graded[it] ?: SubjectGrade(it, "") } + current.filter { it.subjectId !in ids && it.grade.isNotEmpty() }
}

// ---- JSON ----

private fun JsonObject.text(key: String): String? = this[key]?.takeIf { it !is JsonNull }?.jsonPrimitive?.contentOrNull
private fun JsonObject.int(key: String): Int? = this[key]?.takeIf { it !is JsonNull }?.jsonPrimitive?.intOrNull
private fun JsonObject.number(key: String): Double? = this[key]?.takeIf { it !is JsonNull }?.jsonPrimitive?.doubleOrNull

fun parseRecord(o: JsonObject) = AcademicRecord(
    id = o.text("id")!!,
    qualification = o.text("qualification").orEmpty(),
    kind = o.text("kind").orEmpty(),
    examYear = o.int("examYear"),
    formLevel = o.int("formLevel"),
    subjects = (o["subjects"] as? JsonArray).orEmpty().map { it.jsonObject }.map {
        SubjectGrade(it.text("subjectId")!!, it.text("grade").orEmpty(), it.text("customName"))
    },
    confirmed = o.text("status") == "confirmed",
    details = HigherDetails(
        cgpa = o.number("cgpa"),
        muetBand = o.number("muetBand"),
        fieldId = o.text("fieldId"),
        customFieldName = o.text("customFieldName"),
        necCode = o.text("necCode"),
        programmeName = o.text("programmeName"),
        qualificationLevel = o.int("qualificationLevel"),
        stream = o.text("stream"),
        semesterGpas = (o["semesterGpas"] as? JsonArray)?.map { (it as? JsonPrimitive)?.doubleOrNull },
    ),
)

fun parseRecords(body: String): List<AcademicRecord> = Json.parseToJsonElement(body).jsonArray.map { parseRecord(it.jsonObject) }

/** `GET me/records/current` answers `{ record: … }`, with null before the first save. */
fun parseCurrentRecord(body: String): AcademicRecord? =
    (Json.parseToJsonElement(body).jsonObject["record"] as? JsonObject)?.let(::parseRecord)

fun RecordSave.toJson(): JsonObject = buildJsonObject {
    put("qualification", qualification)
    put("kind", kind)
    put("examYear", examYear)
    if (formLevel != null) put("formLevel", formLevel)
    putJsonArray("subjects") {
        for (row in subjects) addJsonObject {
            put("subjectId", row.subjectId)
            put("grade", row.grade)
            put("customName", row.customName)
        }
    }
    // Only a qualification after SPM fills these; the profile service saves them empty otherwise.
    if (kind == "actual" && qualification != "spm") {
        put("cgpa", details.cgpa)
        put("muetBand", details.muetBand)
        put("fieldId", details.fieldId)
        put("customFieldName", details.customFieldName)
        put("necCode", details.necCode)
        put("programmeName", details.programmeName)
        put("qualificationLevel", details.qualificationLevel)
        put("stream", details.stream)
        if (details.semesterGpas == null) put("semesterGpas", JsonNull) else putJsonArray("semesterGpas") { details.semesterGpas.forEach { add(it) } }
    }
}
