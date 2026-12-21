package my.utem.ftmk.edulaunch.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

// "Roadmap saya", as the website builds it (apps/web/lib/roadmap): the road from where the student is now, through
// the routes open to them, to programmes they can reach and careers each leads to. Built only from data the services
// hold (recommendations, the saved plan, careers from ePanduan and MASCO); a branch without data says so.

/** One step of the saved plan: type is route, programme, career or note. */
data class PlanStep(val type: String, val label: String, val programmeId: String? = null)

/** The saved plan: its route (a [Route] code, or "degree" after a diploma), programme and career. */
data class Plan(val steps: List<PlanStep>) {
    val route: String? get() = steps.find { it.type == "route" }?.label
    val programme: PlanStep? get() = steps.find { it.type == "programme" }
    val career: String? get() = steps.find { it.type == "career" }?.label
}

/** A MASCO 2020 unit group for a field, with KESUMA's starting salaries. */
data class CareerGroup(
    val code: String,
    val title: String,
    val titleEn: String?,
    val critical: Boolean,
    val salaries: List<Pair<String, Double>>,
    val occupations: List<Pair<String, String?>>,
) {
    fun title(english: Boolean) = if (english && !titleEn.isNullOrBlank()) titleEn else title
}

/** Careers for a NEC field; [match] "none" means no careers are linked to it. */
data class Careers(val match: String, val groups: List<CareerGroup>)

/** Routes after where the student is, as the website names them (apps/web/lib/roadmap/paths.ts). */
object Route {
    val AFTER_SPM = listOf("foundation", "matriculation", "stpm", "diploma", "tvet")

    /** The routes open from an education level. */
    fun forLevel(level: String?): List<String> = when (level) {
        "after_certificate" -> listOf("diploma")
        "after_preu" -> listOf("degree")
        "form4_5", "after_spm" -> AFTER_SPM
        else -> emptyList()
    }

    /** The route a programme belongs to, by its study level (certificates and skills are TVET). */
    fun ofLevel(studyLevel: String): String? = when (studyLevel) {
        "certificate", "skills" -> "tvet"
        "form4_stream", "foundation", "matriculation", "stpm", "diploma", "degree" -> studyLevel
        else -> null
    }
}

val DIPLOMA_QUALIFICATIONS = setOf("diploma", "dvm", "dkm")

fun isDiplomaHolder(level: String?, higherQualification: String?) = level == "after_preu" && higherQualification in DIPLOMA_QUALIFICATIONS

/** The student's diploma result: confirmed before draft, newest year first. */
fun diplomaRecord(records: List<AcademicRecord>): AcademicRecord? = records
    .filter { it.kind == "actual" && it.qualification in DIPLOMA_QUALIFICATIONS }
    .sortedWith(compareByDescending<AcademicRecord> { it.confirmed }.thenByDescending { it.examYear ?: 0 })
    .firstOrNull()

/** Programmes on a route the student can enter or almost enter: eligible first, then the best match. */
fun reachable(items: List<Recommendation>, route: String): List<Recommendation> = items
    .filter { it.eligibility != Eligibility.NOT_YET && Route.ofLevel(it.studyLevel) == route }
    .sortedWith(compareByDescending<Recommendation> { it.eligibility == Eligibility.ELIGIBLE }.thenByDescending { it.score })

/** Degrees after a diploma: eligible first, then those that continue the diploma best. */
fun degreeOptions(items: List<Recommendation>): List<Recommendation> = items
    .filter { it.studyLevel == "degree" && it.eligibility != Eligibility.NOT_YET }
    .sortedWith(
        compareByDescending<Recommendation> { it.eligibility == Eligibility.ELIGIBLE }
            .thenByDescending { it.continuity?.score ?: 0.0 }
            .thenByDescending { it.score },
    )

/** The Form 4 streams suggested for Form 1–3, best interest match first, at most [limit]. */
fun streamOptions(items: List<Recommendation>, limit: Int = 3): List<Recommendation> = items
    .filter { it.studyLevel == "form4_stream" }
    .sortedByDescending { it.interest?.fit ?: -1.0 }
    .take(limit)

/** KESUMA's starting salary for a qualification line ("Diploma" or "Ijazah"), when it lists one. */
fun CareerGroup.salaryFor(degree: Boolean): Double? {
    val test = if (degree) Regex("ijazah|degree", RegexOption.IGNORE_CASE) else Regex("diploma", RegexOption.IGNORE_CASE)
    return salaries.find { test.containsMatchIn(it.first) }?.second
}

data class PayRange(val min: Double, val max: Double)

fun salaryRange(groups: List<CareerGroup>, degree: Boolean): PayRange? =
    groups.mapNotNull { it.salaryFor(degree) }.takeIf { it.isNotEmpty() }?.let { PayRange(it.min(), it.max()) }

/** Careers to start with a diploma: those with a diploma starting salary; all of them when none has one. */
fun diplomaCareers(groups: List<CareerGroup>): List<CareerGroup> = groups.filter { it.salaryFor(false) != null }.ifEmpty { groups }

/** Starting with a diploma against after a degree, on the same careers only; null when none lists both. */
fun payCompared(groups: List<CareerGroup>): Pair<PayRange, PayRange>? {
    val both = groups.filter { it.salaryFor(false) != null && it.salaryFor(true) != null }
    val diploma = salaryRange(both, false) ?: return null
    val degree = salaryRange(both, true) ?: return null
    return diploma to degree
}

/** A career under a programme: from its ePanduan page ([group] null) or a MASCO group for its field. */
data class CareerOption(val title: String, val shownTitle: String, val group: CareerGroup?)

/** Careers under a programme: those its official page lists first, then MASCO groups for its field, up to [limit], no title twice. */
fun programmeCareers(studyLevel: String, listed: List<String>, groups: List<CareerGroup>, english: Boolean, limit: Int = 4): List<CareerOption> {
    val options = listed.take(limit).map { CareerOption(it, it, null) }.toMutableList()
    val seen = options.map { it.title.lowercase() }.toMutableSet()
    val ranked = if (studyLevel == "diploma") diplomaCareers(groups) else groups
    for (g in ranked) {
        if (options.size >= limit) break
        if (!seen.add(g.title.lowercase())) continue
        options += CareerOption(g.title, g.title(english), g)
    }
    return options
}

/**
 * A programme's name as a short label: without the words every programme on a route shares ("Ijazah Sarjana
 * Muda", "Diploma", "dengan Kepujian"). The full name is shown when it is opened.
 */
fun shortProgrammeName(name: String): String {
    val short = name
        .replace(Regex("^(ijazah\\s+)?sarjana\\s+muda\\s+(?:(?:dengan|&)\\s+)?", RegexOption.IGNORE_CASE), "")
        .replace(Regex("^(diploma\\s+in|foundation\\s+in|bachelor\\s+of|diploma|sijil|asasi)\\s+", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s+dengan\\s+kepujian\\b", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s*\\(\\s*kepujian\\s*\\)", RegexOption.IGNORE_CASE), "")
        .replace(Regex("\\s+with\\s+honou?rs\\b", RegexOption.IGNORE_CASE), "")
        .trim()
    return short.ifEmpty { name }
}

// ---- JSON ----

private fun JsonObject.text(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.contentOrNull
private fun JsonObject.objects(key: String): List<JsonObject> = (this[key] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }

fun parsePlan(body: String): Plan = Plan(Json.parseToJsonElement(body).jsonObject.objects("steps").map {
    PlanStep(it.text("type").orEmpty(), it.text("label").orEmpty(), it.text("programId"))
})

fun planBody(steps: List<PlanStep>): JsonObject = buildJsonObject {
    putJsonArray("steps") {
        steps.forEach { s ->
            addJsonObject {
                put("type", s.type)
                put("label", s.label)
                if (s.type == "programme") put("programId", s.programmeId)
            }
        }
    }
}

fun parseCareers(body: String): Careers {
    val o = Json.parseToJsonElement(body).jsonObject
    return Careers(o.text("match") ?: "none", o.objects("groups").map { g ->
        CareerGroup(
            code = g.text("code").orEmpty(),
            title = g.text("title").orEmpty(),
            titleEn = g.text("titleEn"),
            critical = (g["critical"] as? JsonPrimitive)?.booleanOrNull ?: false,
            salaries = g.objects("salaries").mapNotNull { s -> (s["amount"] as? JsonPrimitive)?.doubleOrNull?.let { s.text("qualification").orEmpty() to it } },
            occupations = g.objects("occupations").map { it.text("title").orEmpty() to it.text("titleEn") },
        )
    })
}
