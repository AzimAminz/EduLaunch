package my.utem.ftmk.edulaunch.data

import java.math.BigDecimal
import java.math.RoundingMode
import java.util.Locale
import my.utem.ftmk.edulaunch.data.SpmSubjectType.KB
import my.utem.ftmk.edulaunch.data.SpmSubjectType.KP
import my.utem.ftmk.edulaunch.data.SpmSubjectType.KS
import my.utem.ftmk.edulaunch.data.SpmSubjectType.PA
import my.utem.ftmk.edulaunch.data.SpmSubjectType.PB
import my.utem.ftmk.edulaunch.data.SpmSubjectType.PC
import my.utem.ftmk.edulaunch.data.SpmSubjectType.PK

// Merit marks as the official calculator on ePanduan (Kementerian Pendidikan Tinggi) works them out, with the same
// steps as packages/contracts/src/merit.ts, and what they are worked out from (apps/web/lib/merit). Every result is
// rounded to two decimals, as the calculator shows it.

const val MERIT_SOURCE_SPM = "https://online.mohe.gov.my/epanduan/kalkulatorMerit/spm"
const val MERIT_SOURCE_CGPA = "https://online.mohe.gov.my/epanduan/kalkulatorMerit/stpm"

/** Rounds like the calculator (JavaScript's toFixed): on the number's exact value, half up. */
private fun round2(n: Double): Double = BigDecimal(n).setScale(2, RoundingMode.HALF_UP).toDouble()

/** Points per SPM grade; a missing subject scores 0. */
private val SPM_POINTS = mapOf("A+" to 18, "A" to 16, "A-" to 14, "B+" to 12, "B" to 10, "C+" to 8, "C" to 6, "D" to 4, "E" to 2, "G" to 0)

/** The four subjects every SPM merit counts (40% of the academic mark), by their official names. */
val SPM_UNIVERSAL = listOf("BAHASA MELAYU", "BAHASA INGGERIS", "MATEMATIK", "SEJARAH")

/** The calculator's streams: the subject types that may fill the "package" part, and how many subjects it counts. */
enum class SpmStream(val types: Set<SpmSubjectType>, val count: Int) {
    STEM_A(setOf(PA), 2),
    STEM_B(setOf(PA, PB), 2),
    STEM_C(setOf(PC, PB), 1),
    HUMANITIES(setOf(KB, KP, KS, PK), 2),
}

/** Our subject names that the calculator spells differently. */
private val SPELLINGS = mapOf(
    "BAHASA ARAB" to "BAHASA ARAB / BAHASA ARAB TINGGI",
    "BAHASA ARAB TINGGI" to "BAHASA ARAB / BAHASA ARAB TINGGI",
    "PENDIDIKAN AL-QURAN DAN AS-SUNNAH" to "PENDIDIKAN AL-QURAN DAN AL-SUNNAH",
    "PENDIDIKAN SYARIAH ISLAMIAH" to "PENDIDIKAN SYARI'AH ISLAMIAH",
)

private fun normalise(name: String) = name.replace("&", "DAN").replace(Regex("""\s+"""), " ").trim().uppercase(Locale.ROOT)
private val BY_NAME by lazy { SPM_MERIT_SUBJECTS.associateBy { normalise(it.name) } }

/** The calculator's entry for a subject name, or null when it is a universal or unknown subject. */
fun spmMeritSubject(name: String): SpmMeritSubject? {
    val key = normalise(name)
    return BY_NAME[key] ?: SPELLINGS[key]?.let { BY_NAME[it] }
}

fun isSpmUniversal(name: String) = normalise(name) in SPM_UNIVERSAL

/** An SPM grade under the subject's official (Malay) name. */
data class SpmResult(val subject: String, val grade: String) {
    val points: Int get() = SPM_POINTS[grade.trim().uppercase(Locale.ROOT)] ?: 0
}

/** One part of the academic mark: the subjects counted, best first, and its share (out of 40, 30 or 10). */
data class MeritPart(val subjects: List<SpmResult>, val mark: Double)

data class SpmMerit(
    val universal: MeritPart,
    /** Universal subjects without a grade: they count as zero. */
    val missing: List<String>,
    val pack: MeritPart,
    val additional: MeritPart,
    /** Out of 90. */
    val academic: Double,
    /** Out of 10. */
    val cocurricular: Double,
    /** Out of 100. */
    val merit: Double,
)

/**
 * The SPM merit, exactly as the calculator adds it up:
 *   universal  = (points of the four universal subjects / 72) × 40
 *   package    = (points of the stream's best package subjects / 36) × 30   (STEM C: one subject, / 18)
 *   additional = (points of the two best other subjects / 36) × 10
 *   academic   = (universal + package + additional) / 80 × 90
 *   merit      = academic + co-curricular (0–10)
 */
fun spmMerit(results: List<SpmResult>, stream: SpmStream, cocurricular: Double): SpmMerit {
    val universal = SPM_UNIVERSAL.map { u -> results.filter { normalise(it.subject) == u }.maxByOrNull { it.points } }
    val others = results.filter { !isSpmUniversal(it.subject) && spmMeritSubject(it.subject) != null }
    val pack = others.filter { spmMeritSubject(it.subject)!!.type in stream.types }.sortedByDescending { it.points }.take(stream.count)
    val additional = others.filter { o -> pack.none { it === o } }.sortedByDescending { it.points }.take(2)

    val counted = universal.filterNotNull()
    val universalMark = counted.sumOf { it.points } / 72.0 * 40
    val packMark = pack.sumOf { it.points } / (stream.count * 18.0) * 30
    val additionalMark = additional.sumOf { it.points } / 36.0 * 10
    val academic = (universalMark + packMark + additionalMark) / 80 * 90
    val koko = cocurricular.coerceIn(0.0, 10.0)
    return SpmMerit(
        universal = MeritPart(counted, round2(universalMark)),
        missing = SPM_UNIVERSAL.filterIndexed { i, _ -> universal[i] == null },
        pack = MeritPart(pack, round2(packMark)),
        additional = MeritPart(additional, round2(additionalMark)),
        academic = round2(academic),
        cocurricular = round2(koko),
        merit = round2(academic + koko),
    )
}

/** The stream the subjects suggest: two sciences is STEM A, sciences and technical STEM B, one vocational STEM C. */
fun suggestSpmStream(results: List<SpmResult>): SpmStream {
    val types = results.mapNotNull { spmMeritSubject(it.subject)?.type }
    return when {
        types.count { it == PA } >= 2 -> SpmStream.STEM_A
        types.count { it == PA || it == PB } >= 2 -> SpmStream.STEM_B
        types.any { it == PC || it == PB } -> SpmStream.STEM_C
        else -> SpmStream.HUMANITIES
    }
}

/** The stream that gives these results the best merit (ties go to the stream the subjects suggest). */
fun bestStream(results: List<SpmResult>): SpmStream = SpmStream.entries.fold(suggestSpmStream(results)) { best, s ->
    if (spmMerit(results, s, 0.0).merit > spmMerit(results, best, 0.0).merit) s else best
}

/** A merit worked out from a CGPA. */
data class CgpaMerit(val academic: Double, val cocurricular: Double, val merit: Double)

/** STPM, matriculation and foundation: (CGPA / 4.00) × 90, plus co-curricular (0–10). */
fun cgpaMerit(cgpa: Double, cocurricular: Double): CgpaMerit {
    val academic = cgpa.coerceIn(0.0, 4.0) / 4 * 90
    val koko = cocurricular.coerceIn(0.0, 10.0)
    return CgpaMerit(round2(academic), round2(koko), round2(academic + koko))
}

/** Diploma and equivalent: (CGPA / 4.00) × 100, with no co-curricular mark. */
fun diplomaMerit(cgpa: Double): Double = round2(cgpa.coerceIn(0.0, 4.0) / 4 * 100)

// ---- What a student's merit is worked out from (apps/web/lib/merit/student.ts) ----

enum class MeritMode { SPM, CGPA, DIPLOMA }
enum class MeritBasis { ACTUAL, TARGET, NONE }

/** An SPM subject: its official name (which decides its type) and its name in the app's language. */
data class LabSubject(val name: String, val label: String)

data class MeritInputs(
    val mode: MeritMode,
    val basis: MeritBasis,
    /** The saved SPM grades, with each subject's official name. */
    val subjects: List<Pair<LabSubject, String>>,
    /** Every SPM subject, for Merit Lab's "add a subject". */
    val catalogue: List<LabSubject>,
    val cgpa: Double?,
    val higherQualification: String?,
    /** The student's education level, or null before onboarding. */
    val level: String?,
    /** The co-curricular mark to start from. */
    val cocurricular: Double,
    /** The programme (or field) named for the qualification after SPM, such as "Diploma Sains Komputer". */
    val priorName: String?,
)

private val CGPA_ROUTES = setOf("stpm", "matriculation", "foundation")
private val DIPLOMA_ROUTES = setOf("diploma", "dvm", "dkm")

/**
 * After pre-university or a diploma, that qualification's CGPA; otherwise SPM: Form 4–5 students' target grades
 * first, everyone else's actual results first. [records] are newest first.
 */
fun meritInputs(me: Me, records: List<AcademicRecord>, subjects: List<Subject>, cocurricular: Double, label: (Subject) -> String): MeritInputs {
    val higher = me.higherQualification
    val higherRecord = higher?.let { q -> records.find { it.qualification == q } }
    val priorName = higherRecord?.details?.let { it.programmeName ?: it.customFieldName }
    if (higher in CGPA_ROUTES || higher in DIPLOMA_ROUTES) {
        val cgpa = higherRecord?.details?.cgpa
        return MeritInputs(
            mode = if (higher in DIPLOMA_ROUTES) MeritMode.DIPLOMA else MeritMode.CGPA,
            basis = if (cgpa != null) MeritBasis.ACTUAL else MeritBasis.NONE,
            subjects = emptyList(), catalogue = emptyList(), cgpa = cgpa, higherQualification = higher,
            level = me.educationLevel, cocurricular = cocurricular, priorName = priorName,
        )
    }
    val spm = subjects.filter { it.qualification == "spm" }
    val byId = spm.associateBy { it.id }
    val actual = records.find { it.qualification == "spm" && it.kind == "actual" }
    val target = records.find { it.qualification == "spm" && it.kind == "target" }
    // Form 4–5 plan with their targets (a trial result saved as actual does not replace them); others use real results.
    val useTarget = if (me.educationLevel == "form4_5") target != null else actual == null && target != null
    val record = if (useTarget) target else actual
    return MeritInputs(
        mode = MeritMode.SPM,
        basis = when { record == null -> MeritBasis.NONE; useTarget -> MeritBasis.TARGET; else -> MeritBasis.ACTUAL },
        subjects = record?.subjects.orEmpty().mapNotNull { row -> byId[row.subjectId]?.let { LabSubject(it.name, label(it)) to row.grade } },
        catalogue = spm.map { LabSubject(it.name, label(it)) }.sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.label }),
        cgpa = null, higherQualification = higher, level = me.educationLevel, cocurricular = cocurricular, priorName = priorName,
    )
}

/** A student's merit and whose formula it came from. */
data class StudentMerit(val mode: MeritMode, val merit: Double)

/** The merit from the profile, or null when there is nothing to work it out from. */
fun MeritInputs.merit(): StudentMerit? = when (mode) {
    MeritMode.SPM -> subjects.takeIf { it.isNotEmpty() }?.map { (s, grade) -> SpmResult(s.name, grade) }
        ?.let { spmMerit(it, bestStream(it), cocurricular).merit }
    MeritMode.CGPA -> cgpa?.let { cgpaMerit(it, cocurricular).merit }
    MeritMode.DIPLOMA -> cgpa?.let(::diplomaMerit)
}?.let { StudentMerit(mode, it) }

// ---- Against a programme's average merit (apps/web/lib/merit/compare.ts) ----

/** Where a merit stands against the average of the students offered a place: the house rule for "offer chance". */
enum class Level { HIGH, MEDIUM, LOW }

data class Standing(val chance: Level, val merit: Double, val average: Double, val gap: Double, val year: Int)

/** Whose merits a programme's average was made from: SPM leavers, or pre-university and diploma students. */
private fun averageIsSpm(entryRoutes: List<String>): Boolean? = when {
    "spm" in entryRoutes -> true
    entryRoutes.any { it in setOf("stpm", "matrikulasi", "asasi", "diploma", "dkm", "dvm") } -> false
    else -> null
}

/**
 * At least 3 marks above the average is a high chance, no more than 2 below a moderate one. Null without an average,
 * or when it was made from another group of candidates: those marks come from different formulas.
 */
fun compareMerit(student: StudentMerit, entryRoutes: List<String>, average: AverageMerit?): Standing? {
    average ?: return null
    if (averageIsSpm(entryRoutes) != (student.mode == MeritMode.SPM)) return null
    val gap = round2(student.merit - average.value)
    val chance = when { gap >= 3 -> Level.HIGH; gap >= -2 -> Level.MEDIUM; else -> Level.LOW }
    return Standing(chance, student.merit, average.value, gap, average.intakeYear)
}
