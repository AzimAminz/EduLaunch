package my.utem.ftmk.edulaunch.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject

// Knowing yourself, as the website does it (apps/web/lib/interests, apps/web/app/[lang]/(portal)/aktiviti): the
// interest test (the O*NET Mini Interest Profiler, 30 activities answered 0–4, scored into the six Holland types)
// and short exploration activities whose enjoyment rating nudges the interest match. The services keep everything.

/** The six Holland types in their hexagon order. */
val RIASEC = listOf('R', 'I', 'A', 'S', 'E', 'C')

/** Answers run from 0 ("strongly dislike") to 4 ("strongly like"). */
const val ANSWER_MAX = 4

data class InterestQuestion(val id: String, val text: String, val textEn: String?) {
    fun label(english: Boolean) = if (english && !textEn.isNullOrBlank()) textEn else text
}

/** [scores] per type out of 20; [code] the three strongest, strongest first ("IRC"); [completedAt] ISO 8601. */
data class InterestResult(val scores: Map<Char, Int>, val code: String, val completedAt: String?) {
    val top: List<Char> get() = code.toList()

    /** All six, highest first; ties keep the hexagon order (as the website sorts them). */
    val ordered: List<Char> get() = RIASEC.sortedWith(compareByDescending<Char> { scores[it] ?: 0 }.thenBy { RIASEC.indexOf(it) })
}

/** The test as `GET /api/profile/me/interest-test` returns it: questions, answers saved so far, and the last result. */
data class InterestTest(
    val questions: List<InterestQuestion>,
    val answers: Map<String, Int>,
    val result: InterestResult?,
    /** Answers given since the last result, while the student takes it again. */
    val answeredSinceResult: Int,
    /** The question open when the student left, and the ones flagged to come back to. */
    val current: Int,
    val flags: List<String>,
) {
    val answered: Int get() = questions.count { it.id in answers }
    val allAnswered: Boolean get() = questions.isNotEmpty() && answered == questions.size

    /** The next question without an answer after [from], wrapping round; null when all are answered. */
    fun nextOpen(from: Int, all: Map<String, Int> = answers): Int? {
        for (step in 1..questions.size) {
            val i = (from + step) % questions.size
            if (questions[i].id !in all) return i
        }
        return null
    }
}

/** An exploration activity as the catalogue lists it. */
data class ActivitySummary(
    val id: String,
    val fieldId: String,
    val title: String,
    val titleEn: String?,
    val type: String,
    val summary: String?,
    val summaryEn: String?,
    val minutes: Int?,
    val fieldName: String,
    val fieldNameEn: String?,
) {
    fun title(english: Boolean) = if (english && !titleEn.isNullOrBlank()) titleEn else title
    fun summary(english: Boolean) = if (english && !summaryEn.isNullOrBlank()) summaryEn else summary
    fun field(english: Boolean) = if (english && !fieldNameEn.isNullOrBlank()) fieldNameEn else fieldName
}

/** A text in both languages, as activity content holds it. */
data class Bilingual(val ms: String, val en: String) {
    fun pick(english: Boolean) = if (english) en else ms
}

/** One question of an activity: [answer] is the index of the right option, [explain] why. */
data class ActivityStep(val prompt: Bilingual, val options: List<Bilingual>, val answer: Int, val explain: Bilingual)

data class ActivityDetail(val summary: ActivitySummary, val intro: Bilingual, val steps: List<ActivityStep>, val outro: Bilingual)

/** An activity the student finished: how much they enjoyed it (1 to 5) and their own note. */
data class ActivityAttempt(val activityId: String, val rating: Int?, val reflection: String?, val completedAt: String?)

/** The service's word for "this student has saved as many activities as allowed". */
const val TOO_MANY_ACTIVITIES = "too_many_activities"

// ---- JSON ----

private fun JsonObject.text(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.contentOrNull
private fun JsonObject.int(key: String): Int? = (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.intOrNull
private fun JsonObject.objects(key: String): List<JsonObject> = (this[key] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }

fun parseInterestTest(body: String): InterestTest {
    val o = Json.parseToJsonElement(body).jsonObject
    val result = o["result"] as? JsonObject
    val scores = result?.get("scores") as? JsonObject
    val progress = o["progress"] as? JsonObject
    return InterestTest(
        questions = o.objects("questions").map { InterestQuestion(it.text("id").orEmpty(), it.text("text").orEmpty(), it.text("textEn")) },
        answers = (o["answers"] as? JsonObject).orEmpty().mapNotNull { (id, v) -> (v as? JsonPrimitive)?.intOrNull?.let { id to it } }.toMap(),
        result = result?.let { r ->
            InterestResult(RIASEC.associateWith { scores?.int(it.toString()) ?: 0 }, r.text("code").orEmpty(), r.text("completedAt"))
        }?.takeIf { it.code.isNotEmpty() },
        answeredSinceResult = o.int("answeredSinceResult") ?: 0,
        current = progress?.int("current") ?: 0,
        flags = (progress?.get("flags") as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull },
    )
}

fun interestAnswerBody(questionId: String, answer: Int): JsonObject = buildJsonObject {
    putJsonArray("answers") { addJsonObject { put("questionId", questionId); put("answer", answer) } }
}

fun interestProgressBody(current: Int, flags: List<String>): JsonObject = buildJsonObject {
    put("current", current)
    putJsonArray("flags") { flags.forEach { add(it) } }
}

private fun parseSummary(o: JsonObject) = ActivitySummary(
    id = o.text("id").orEmpty(),
    fieldId = o.text("fieldId").orEmpty(),
    title = o.text("title").orEmpty(),
    titleEn = o.text("titleEn"),
    type = o.text("type").orEmpty(),
    summary = o.text("summary"),
    summaryEn = o.text("summaryEn"),
    minutes = o.int("minutes"),
    fieldName = o.text("fieldName").orEmpty(),
    fieldNameEn = o.text("fieldNameEn"),
)

private fun bilingual(o: JsonObject?) = Bilingual(o?.text("ms").orEmpty(), o?.text("en") ?: o?.text("ms").orEmpty())

fun parseActivities(body: String): List<ActivitySummary> = Json.parseToJsonElement(body).jsonArray.mapNotNull { it as? JsonObject }.map(::parseSummary)

fun parseActivity(body: String): ActivityDetail {
    val o = Json.parseToJsonElement(body).jsonObject
    val content = o["content"] as? JsonObject
    return ActivityDetail(
        summary = parseSummary(o),
        intro = bilingual(content?.get("intro") as? JsonObject),
        steps = content?.objects("steps").orEmpty().map { s ->
            ActivityStep(
                prompt = bilingual(s["prompt"] as? JsonObject),
                options = (s["options"] as? JsonArray).orEmpty().map { bilingual(it as? JsonObject) },
                answer = s.int("answer") ?: 0,
                explain = bilingual(s["explain"] as? JsonObject),
            )
        },
        outro = bilingual(content?.get("outro") as? JsonObject),
    )
}

fun parseActivityAttempts(body: String): List<ActivityAttempt> = Json.parseToJsonElement(body).jsonArray.mapNotNull { it as? JsonObject }.map {
    ActivityAttempt(it.text("activityId").orEmpty(), it.int("enjoymentRating"), it.text("reflection"), it.text("completedAt"))
}

fun activityBody(rating: Int, reflection: String): JsonObject = buildJsonObject {
    put("enjoymentRating", rating)
    put("reflection", reflection.trim().take(500).ifEmpty { null })
}
