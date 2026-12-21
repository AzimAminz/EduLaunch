package my.utem.ftmk.edulaunch.data

import io.ktor.http.HttpMethod
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

// Ask AI and the student's notices, as the website does them (apps/web/lib/ask, apps/web/lib/engagement).

/** A notice for the student; [type] decides the wording, [message] is the stored English text (a fallback). */
data class Notice(
    val id: String,
    val programmeId: String?,
    val type: String,
    val message: String,
    /** results_released: the exam ("spm", "stpm", "matriculation") and its year. */
    val exam: String?,
    val year: String?,
    val readAt: String?,
    val createdAt: String?,
) {
    val unread: Boolean get() = readAt == null
}

/** The student's notices (engagement service): newest first, up to 50. */
object EngagementApi {
    suspend fun notices(): List<Notice> = parseNotices(call(HttpMethod.Get, "/me/notifications"))

    suspend fun unreadCount(): Int =
        (Json.parseToJsonElement(call(HttpMethod.Get, "/me/notifications/unread-count")).jsonObject["count"] as? JsonPrimitive)?.intOrNull ?: 0

    suspend fun markRead(id: String) {
        call(HttpMethod.Post, "/me/notifications/$id/read", JsonObject(emptyMap()))
    }

    suspend fun markAllRead() {
        call(HttpMethod.Post, "/me/notifications/read-all", JsonObject(emptyMap()))
    }

    /** The questions the student sent to the EduLaunch team, with the answers once closed. */
    suspend fun tickets(): List<Ticket> = parseTickets(call(HttpMethod.Get, "/tickets/mine"))

    /** Throws [ApiException] with code [TOO_MANY_OPEN] while 5 questions are still unanswered. */
    suspend fun openTicket(category: String, programmeId: String?, message: String) {
        call(HttpMethod.Post, "/tickets", buildJsonObject {
            put("category", category)
            put("programId", programmeId)
            put("message", message.trim().take(2000))
        })
    }

    private suspend fun call(method: HttpMethod, path: String, body: JsonObject? = null) = studentCall(method, "/engagement$path", body)
}

/** The service's word for "this student has too many unanswered questions". */
const val TOO_MANY_OPEN = "too_many_open"

/** A question to the EduLaunch team: category wrong_data, account or other; status open, in_progress or closed. */
data class Ticket(
    val id: String,
    val category: String,
    val programmeId: String?,
    val message: String,
    val reply: String?,
    val status: String,
    val createdAt: String?,
    val closedAt: String?,
)

fun parseTickets(body: String): List<Ticket> = Json.parseToJsonElement(body).jsonArray.mapNotNull { it as? JsonObject }.map {
    Ticket(it.text("id").orEmpty(), it.text("category") ?: "other", it.text("programId"), it.text("message").orEmpty(), it.text("adminReply"),
        it.text("status") ?: "open", it.text("createdAt"), it.text("closedAt"))
}

/** A page or programme an answer was written from. [url] starting with "/" is a page of the website. */
data class AskSource(val n: Int, val kind: String, val title: String, val url: String, val officialUrl: String?)

/**
 * What the assistant answered. [status] is the service's word: answered (with [answer] and [sources]), or a fixed
 * reply such as greeting, off_topic, eligibility, recommend, busy; "error" when the question could not be sent.
 */
data class AskReply(val status: String, val answer: String? = null, val sources: List<AskSource> = emptyList())

/**
 * EduLaunch's assistant (content service). Only the questions in this chat are sent, never the student's profile or
 * results; [earlier] is the student's previous questions, so follow-ups make sense. The model runs on our own
 * machine, so an answer can take a while.
 */
object AskApi {
    private const val TIMEOUT = 50_000L

    suspend fun ask(question: String, english: Boolean, earlier: List<String>): AskReply {
        val text = question.trim().take(400)
        val body = buildJsonObject {
            put("question", text)
            put("lang", if (english) "en" else "ms")
            putJsonArray("earlier") { earlier.takeLast(3).forEach { add(it.take(400)) } }
        }
        return try {
            parseAsk(studentCall(HttpMethod.Post, "/content/ask", body, TIMEOUT))
        } catch (e: ApiException) {
            if (e.status == 401) throw e
            AskReply(if (e.status == 429) "busy" else "error")
        }
    }
}

// ---- JSON ----

private fun JsonObject.text(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.contentOrNull

fun parseNotices(body: String): List<Notice> = Json.parseToJsonElement(body).jsonArray.mapNotNull { it as? JsonObject }.map { n ->
    val data = n["data"] as? JsonObject
    Notice(
        id = n.text("id").orEmpty(),
        programmeId = n.text("programId"),
        type = n.text("type").orEmpty(),
        message = n.text("message").orEmpty(),
        exam = data?.text("exam"),
        year = data?.text("year"),
        readAt = n.text("readAt"),
        createdAt = n.text("createdAt"),
    )
}

private val ASK_STATUSES = setOf(
    "answered", "ungrounded", "no_sources", "unavailable", "busy", "eligibility", "off_topic", "blocked",
    "personal_data", "self_harm", "greeting", "thanks", "about", "recommend",
)

/** The service's answer as the website reads it: an "answered" without text counts as not found. */
fun parseAsk(body: String): AskReply {
    val o = runCatching { Json.parseToJsonElement(body).jsonObject }.getOrNull() ?: return AskReply("error")
    val status = o.text("status")?.takeIf { it in ASK_STATUSES } ?: return AskReply("error")
    val sources = (o["sources"] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }.take(10).map {
        AskSource((it["n"] as? JsonPrimitive)?.intOrNull ?: 0, it.text("kind").orEmpty(), it.text("title").orEmpty(), it.text("url").orEmpty(), it.text("officialUrl"))
    }
    val answer = o.text("answer")
    return when {
        status == "answered" && !answer.isNullOrBlank() -> AskReply(status, answer, sources)
        status == "answered" -> AskReply("ungrounded")
        status == "unavailable" || status == "eligibility" -> AskReply(status, sources = sources)
        else -> AskReply(status)
    }
}
