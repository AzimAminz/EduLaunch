package my.utem.ftmk.edulaunch.data

import android.util.Base64
import io.ktor.client.network.sockets.ConnectTimeoutException
import io.ktor.client.plugins.HttpRequestTimeoutException
import io.ktor.client.plugins.timeout
import io.ktor.client.request.accept
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.content.TextContent
import io.ktor.http.isSuccess
import java.io.IOException
import java.net.SocketTimeoutException
import java.util.Locale
import java.util.UUID
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import my.utem.ftmk.edulaunch.BuildConfig

// Reading an SPM result slip: the content service reads the file (nothing is stored there) and this matches the
// rows to the official subjects, with the website's rules (apps/web/lib/academic/slip.ts).

/** One row read from a slip. */
data class SlipRow(val code: String, val name: String, val grade: String?, val confidence: Double)

data class SlipReading(val examYear: Int?, val rows: List<SlipRow>)

enum class SlipFailure { SIZE, UNREADABLE, NO_SUBJECTS, BUSY, OFFLINE, GENERIC }

class SlipException(val reason: SlipFailure, cause: Throwable? = null) : Exception("Slip not read: $reason", cause)

/** The largest file the content service takes (MAX_SLIP_BYTES). */
const val MAX_SLIP_BYTES = 8 * 1024 * 1024

object SlipApi {
    /** The service's answer, for [parseSlipReading]. Throws [SlipException], or [ApiException] 401 when signed out. */
    suspend fun read(mime: String, file: ByteArray): String {
        val path = "/api/content/slips/read"
        val token = Backend.auth.currentAccessTokenOrNull() ?: throw ApiException(401, path)
        val body = buildJsonObject {
            put("mime", mime)
            put("data", Base64.encodeToString(file, Base64.NO_WRAP))
        }
        val response = try {
            Backend.http.post("${BuildConfig.GATEWAY_URL}$path") {
                // Reading a photo takes several seconds; the gateway itself gives up after 45.
                timeout { requestTimeoutMillis = 60_000; socketTimeoutMillis = 60_000 }
                bearerAuth(token)
                accept(ContentType.Application.Json)
                setBody(TextContent(body.toString(), ContentType.Application.Json))
            }
        } catch (e: HttpRequestTimeoutException) {
            throw SlipException(SlipFailure.GENERIC, e)
        } catch (e: ConnectTimeoutException) {
            throw SlipException(SlipFailure.OFFLINE, e)
        } catch (e: SocketTimeoutException) {
            throw SlipException(SlipFailure.GENERIC, e)
        } catch (e: IOException) {
            throw SlipException(SlipFailure.OFFLINE, e)
        }
        when (val status = response.status.value) {
            401, 403 -> throw ApiException(401, path) // the service answers 403 without a student session
            413 -> throw SlipException(SlipFailure.SIZE)
            422 -> throw SlipException(SlipFailure.UNREADABLE)
            429 -> throw SlipException(SlipFailure.BUSY)
        }
        if (!response.status.isSuccess()) throw SlipException(SlipFailure.GENERIC, ApiException(response.status.value, path))
        return response.bodyAsText()
    }
}

fun parseSlipReading(body: String): SlipReading {
    val root = Json.parseToJsonElement(body).jsonObject
    return SlipReading(
        examYear = root["examYear"]?.jsonPrimitive?.intOrNull,
        rows = root["rows"]!!.jsonArray.map { it.jsonObject }.map { r ->
            SlipRow(
                code = r["code"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                name = r["name"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                grade = r["grade"]?.jsonPrimitive?.contentOrNull,
                confidence = r["confidence"]?.jsonPrimitive?.doubleOrNull ?: 0.0,
            )
        },
    )
}

/** Why a row needs the student's eye (SlipFlag on the website). */
enum class SlipFlag { LOW_CONFIDENCE, NO_GRADE, UNKNOWN_CODE, NAME_DIFFERS, NOT_IN_LIST }

/** A slip row as a row of results; [readAs] is the name as it was read. */
data class MatchedSlipRow(val grade: SubjectGrade, val flags: List<SlipFlag>, val readAs: String)

private const val SURE_ENOUGH = 0.9

/** A row with no code is taken only when its name is at least this close to an official SPM subject. */
private const val NAME_MATCH = 0.8

private fun norm(s: String) = s.uppercase(Locale.ROOT).filter { it in 'A'..'Z' }

/** How alike two names are, 0 to 1 (edit distance over the longer length). */
fun similarity(a: String, b: String): Double {
    val x = norm(a)
    val y = norm(b)
    if (x.isEmpty() || y.isEmpty()) return 0.0
    val prev = IntArray(y.length + 1) { it }
    for (i in 1..x.length) {
        var diag = prev[0]
        prev[0] = i
        for (j in 1..y.length) {
            val up = prev[j]
            prev[j] = minOf(prev[j] + 1, prev[j - 1] + 1, diag + if (x[i - 1] == y[j - 1]) 0 else 1)
            diag = up
        }
    }
    return 1 - prev[y.length].toDouble() / maxOf(x.length, y.length)
}

private fun titleCase(s: String) =
    s.lowercase(Locale.ROOT).split(" ").joinToString(" ") { word -> word.replaceFirstChar { it.uppercase(Locale.ROOT) } }

/**
 * Rows read from a slip, as results (matchSlipRows): each code is looked up in the official SPM codes and then in our
 * subject list; a row without a code is found by its name, and dropped when it is not an SPM subject (a stray line of
 * the slip); anything unsure is flagged. [subjects] are the SPM subjects. Nothing is saved here.
 */
fun matchSlipRows(read: List<SlipRow>, subjects: List<Subject>): List<MatchedSlipRow> {
    val out = mutableListOf<MatchedSlipRow>()
    for (r in read) {
        val byName = if (r.code.isEmpty()) {
            SPM_SUBJECT_CODES.values.maxBy { similarity(r.name, it) }.takeIf { similarity(r.name, it) >= NAME_MATCH } ?: continue
        } else {
            null
        }
        val official = byName ?: SPM_SUBJECT_CODES[r.code]
        val wanted = official ?: r.name
        val subject = subjects.find { s -> (listOf(s.name, s.nameEn.orEmpty()) + s.aliases).any { it.isNotBlank() && norm(it) == norm(wanted) } }
        // A subject read twice (a misread code) is kept once, the first time.
        if (subject != null && out.any { it.grade.subjectId == subject.id }) continue
        val grade = r.grade?.takeIf { it in ResultsForm.ACTUAL.grades }.orEmpty()
        val flags = buildList {
            if (r.confidence < SURE_ENOUGH) add(SlipFlag.LOW_CONFIDENCE)
            if (grade.isEmpty()) add(SlipFlag.NO_GRADE)
            if (official == null) add(SlipFlag.UNKNOWN_CODE)
            else if (similarity(r.name, official) < (if (byName != null) 0.95 else 0.75)) add(SlipFlag.NAME_DIFFERS)
            if (subject == null) add(SlipFlag.NOT_IN_LIST)
        }
        val row = if (subject != null) SubjectGrade(subject.id, grade)
        else SubjectGrade(UUID.randomUUID().toString(), grade, titleCase(wanted).take(80))
        out += MatchedSlipRow(row, flags, r.name)
    }
    return out
}
