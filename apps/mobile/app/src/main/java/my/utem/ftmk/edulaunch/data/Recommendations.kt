package my.utem.ftmk.edulaunch.data

import io.ktor.http.HttpMethod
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
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

// The recommendation service, through the gateway, as the signed-in student (like apps/web/lib/recommendation/api.ts):
// eligibility checks, other ways in, and the ranked list. The service decides everything by rules; the phone shows it.

/** Whether the student can enter a programme, from the official requirements. */
enum class Eligibility(val code: String) { ELIGIBLE("eligible"), ALMOST("almost"), NOT_YET("not_yet") }

/** One requirement as it was checked. [required] and [actual] are a grade or a number, as the service sent it. */
data class CheckedRule(
    val type: String,
    val subjectId: String? = null,
    val required: String? = null,
    val actual: String? = null,
    val passed: Boolean = false,
    val minGrade: String? = null,
    val subjectIds: List<String> = emptyList(),
    /** Not decided from the student's results; they confirm it themselves. */
    val unknown: Boolean = false,
)

/** Rules of which one is enough (most groups have just one rule). */
data class RuleGroup(val passed: Boolean, val rules: List<CheckedRule>)

data class GradeChange(val subjectId: String, val from: String, val to: String)

/** A grade the check used, and the scale it belongs to ("spm", "stpm"…). */
data class CheckedGrade(val subjectId: String, val grade: String, val scale: String)

sealed interface EligibilityAnswer {
    /** No verified requirement yet. */
    data object NoRequirement : EligibilityAnswer
    /** The programme does not take the student's route; it takes [routes]. */
    data class NoRoute(val routes: List<String>) : EligibilityAnswer
    data class NoResults(val entryRoute: String, val missingCgpa: Boolean) : EligibilityAnswer
    data class Checked(
        val entryRoute: String,
        val status: Eligibility,
        val isTargetBased: Boolean,
        val groups: List<RuleGroup>,
        val toConfirm: List<String>,
        /** The fewest raises that would make the student eligible; null when raising grades is not enough. */
        val improve: List<GradeChange>?,
        val grades: List<CheckedGrade>,
    ) : EligibilityAnswer
}

data class PathwayOption(val programmeId: String, val name: String, val institutionId: String?, val studyLevel: String, val status: Eligibility)
data class PathwayStep(val route: String, val options: List<PathwayOption>)
data class Pathways(val steps: List<PathwayStep>, val similar: List<PathwayOption>)

data class InterestMatch(val fit: Double, val level: Level, val sharedTypes: List<Char>, val fieldId: String?, val specialisation: String?)

/** [fieldMatch]: same, related, none, or null when only the names were compared ([textSimilarity]). */
data class Continuity(val score: Double, val fieldMatch: String?, val textSimilarity: Double?, val qualification: String, val name: String?) {
    /** The field match to show: close names count as a related field (apps/web cadangan page). */
    val shownMatch: String get() = fieldMatch ?: if ((textSimilarity ?: 0.0) >= 0.7) "related" else "none"
}

data class Recommendation(
    val programmeId: String,
    val name: String,
    val eligibility: Eligibility,
    /** Out of 100: interests, earlier study and subject strength. */
    val score: Int,
    val isTopMatch: Boolean,
    val isTargetBased: Boolean,
    val institutionId: String?,
    val studyLevel: String,
    val durationSemesters: Int?,
    val entryRoutes: List<String>,
    val averageMerit: AverageMerit?,
    val interest: InterestMatch?,
    val continuity: Continuity?,
    val met: List<CheckedRule>,
    val unmet: List<List<CheckedRule>>,
    val toConfirm: List<String>,
) {
    /** 80 and over is a strong match, 65 and over a fair one (apps/web/lib/recommendation/present.ts). */
    val match: Level get() = when { score >= 80 -> Level.HIGH; score >= 65 -> Level.MEDIUM; else -> Level.LOW }
}

data class RecommendationList(val items: List<Recommendation>, val generatedAt: String?, val needsAlternatives: Boolean) {
    fun count(status: Eligibility) = items.count { it.eligibility == status }
}

enum class RecommendationSort { MATCH, CONTINUITY, INTEREST, CHANCE, NAME }

/** Orders a tab's programmes; ties keep the overall score's order. */
fun List<Recommendation>.sortedFor(sort: RecommendationSort, merit: StudentMerit?): List<Recommendation> {
    val byScore = compareByDescending<Recommendation> { it.score }
    fun gap(r: Recommendation) = merit?.let { compareMerit(it, r.entryRoutes, r.averageMerit)?.gap } ?: Double.NEGATIVE_INFINITY
    return sortedWith(when (sort) {
        RecommendationSort.MATCH -> byScore
        RecommendationSort.CONTINUITY -> compareByDescending<Recommendation> { it.continuity?.score ?: -1.0 }.then(byScore)
        RecommendationSort.INTEREST -> compareByDescending<Recommendation> { it.interest?.fit ?: -1.0 }.then(byScore)
        RecommendationSort.CHANCE -> compareByDescending<Recommendation> { gap(it) }.then(byScore)
        RecommendationSort.NAME -> compareBy(String.CASE_INSENSITIVE_ORDER) { it.name }
    })
}

/** The best match the student can get into (eligible, else almost); never one they cannot get into yet. */
fun List<Recommendation>.topMatch(): Recommendation? =
    find { it.eligibility == Eligibility.ELIGIBLE && it.isTopMatch }
        ?: find { it.eligibility == Eligibility.ELIGIBLE }
        ?: find { it.eligibility == Eligibility.ALMOST }

object RecommendationApi {
    /** Working the list out again compares every programme, so it may take a while. */
    private const val LIST_TIMEOUT = 60_000L

    suspend fun eligibility(programmeId: String): EligibilityAnswer = parseEligibility(call(HttpMethod.Get, "/me/eligibility/$programmeId"))

    /** The same check with some grades changed; nothing is saved. */
    suspend fun whatIf(programmeId: String, changes: List<CheckedGrade>): EligibilityAnswer = parseEligibility(
        call(HttpMethod.Post, "/me/eligibility/$programmeId/what-if", buildJsonObject {
            putJsonArray("grades") {
                changes.forEach { addJsonObject { put("subjectId", it.subjectId); put("grade", it.grade) } }
            }
        }),
    )

    /** Other ways in, or null when there are none to show (already eligible, or no results yet). */
    suspend fun pathways(programmeId: String): Pathways? = parsePathways(call(HttpMethod.Get, "/me/pathways/$programmeId"))

    /**
     * Set when this phone changes the education level or results. The service keeps its list until it hears of the
     * change (and it does not hear of a new level), so the next read asks for a new one.
     */
    @Volatile
    var outdated = false

    suspend fun list(): RecommendationList =
        if (outdated) refresh() else parseRecommendations(call(HttpMethod.Get, "/me/recommendations", timeout = LIST_TIMEOUT))

    suspend fun refresh(): RecommendationList =
        parseRecommendations(call(HttpMethod.Post, "/me/recommendations/refresh", timeout = LIST_TIMEOUT)).also { outdated = false }

    private suspend fun call(method: HttpMethod, path: String, body: JsonObject? = null, timeout: Long? = null) =
        studentCall(method, "/recommendation$path", body, timeout)
}

// ---- JSON ----

private fun JsonObject.value(key: String): JsonPrimitive? = (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }
private fun JsonObject.text(key: String): String? = value(key)?.contentOrNull
private fun JsonObject.flag(key: String): Boolean = value(key)?.booleanOrNull ?: false
private fun JsonObject.objects(key: String): List<JsonObject> = (this[key] as? JsonArray).orEmpty().map { it.jsonObject }
private fun JsonObject.texts(key: String): List<String> = (this[key] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull }
private fun JsonObject.eligibility(key: String) = text(key).let { code -> Eligibility.entries.find { it.code == code } ?: Eligibility.NOT_YET }
private fun JsonObject.level(key: String) = when (text(key)) { "high" -> Level.HIGH; "medium" -> Level.MEDIUM; else -> Level.LOW }

private fun parseRule(o: JsonObject) = CheckedRule(
    type = o.text("type").orEmpty(),
    subjectId = o.text("subjectId"),
    required = o.text("required"),
    actual = o.text("actual"),
    passed = o.flag("passed"),
    minGrade = o.text("minGrade"),
    subjectIds = o.texts("subjectIds"),
    unknown = o.flag("unknown"),
)

fun parseEligibility(body: String): EligibilityAnswer {
    val o = Json.parseToJsonElement(body).jsonObject
    return when (o.text("state")) {
        "no_route" -> EligibilityAnswer.NoRoute(o.texts("routes"))
        "no_results" -> EligibilityAnswer.NoResults(o.text("entryRoute").orEmpty(), missingCgpa = o.text("missing") == "cgpa")
        "checked" -> EligibilityAnswer.Checked(
            entryRoute = o.text("entryRoute").orEmpty(),
            status = o.eligibility("status"),
            isTargetBased = o.flag("isTargetBased"),
            groups = o.objects("groups").map { g -> RuleGroup(g.flag("passed"), g.objects("rules").map(::parseRule)) },
            toConfirm = o.texts("toConfirm"),
            improve = (o["improve"] as? JsonArray)?.map { it.jsonObject }?.map { GradeChange(it.text("subjectId").orEmpty(), it.text("from").orEmpty(), it.text("to").orEmpty()) },
            grades = o.objects("grades").map { CheckedGrade(it.text("subjectId").orEmpty(), it.text("grade").orEmpty(), it.text("scale").orEmpty()) },
        )
        else -> EligibilityAnswer.NoRequirement
    }
}

private fun parseOption(o: JsonObject) =
    PathwayOption(o.text("programId")!!, o.text("name").orEmpty(), o.text("institutionId"), o.text("studyLevel").orEmpty(), o.eligibility("status"))

fun parsePathways(body: String): Pathways? {
    val o = Json.parseToJsonElement(body).jsonObject
    if (o.text("state") != "found") return null
    return Pathways(
        steps = o.objects("steps").map { PathwayStep(it.text("route").orEmpty(), it.objects("options").map(::parseOption)) },
        similar = o.objects("similar").map(::parseOption),
    )
}

fun parseRecommendations(body: String): RecommendationList {
    val o = Json.parseToJsonElement(body).jsonObject
    return RecommendationList(
        items = o.objects("items").map { item ->
            val d = item["details"] as? JsonObject ?: JsonObject(emptyMap())
            Recommendation(
                programmeId = item.text("programId")!!,
                name = item.text("programName").orEmpty(),
                eligibility = item.eligibility("eligibility"),
                score = item.value("score")?.doubleOrNull?.let { Math.round(it).toInt() } ?: 0,
                isTopMatch = item.flag("isTopMatch"),
                isTargetBased = item.flag("isTargetBased"),
                institutionId = d.text("institutionId"),
                studyLevel = d.text("studyLevel").orEmpty(),
                durationSemesters = d.value("durationSemesters")?.intOrNull,
                entryRoutes = d.texts("entryRoutes"),
                averageMerit = (d["averageMerit"] as? JsonObject)?.let { m ->
                    val year = m.value("intakeYear")?.intOrNull
                    val value = m.value("value")?.doubleOrNull
                    if (year != null && value != null) AverageMerit(year, value) else null
                },
                interest = (d["interest"] as? JsonObject)?.let { i ->
                    InterestMatch(i.value("fit")?.doubleOrNull ?: 0.0, i.level("level"), i.texts("sharedTypes").mapNotNull { it.firstOrNull() }, i.text("fieldId"), i.text("specialisation"))
                },
                continuity = (d["continuity"] as? JsonObject)?.let { c ->
                    Continuity(c.value("score")?.doubleOrNull ?: 0.0, c.text("fieldMatch"), c.value("textSimilarity")?.doubleOrNull, c.text("qualification").orEmpty(), c.text("name"))
                },
                met = d.objects("met").map(::parseRule),
                unmet = (d["unmet"] as? JsonArray).orEmpty().map { group -> group.jsonArray.map { parseRule(it.jsonObject) } },
                toConfirm = d.texts("toConfirm"),
            )
        },
        generatedAt = o.text("generatedAt"),
        needsAlternatives = o.flag("needsAlternativePathways"),
    )
}
