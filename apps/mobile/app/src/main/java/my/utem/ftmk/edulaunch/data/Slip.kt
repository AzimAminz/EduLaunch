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

/** Official SPM subject codes: a copy of packages/contracts/src/merit-subjects.ts, the compulsory subjects first. */
val SPM_SUBJECT_CODES: Map<String, String> = linkedMapOf(
    "1103" to "BAHASA MELAYU",
    "1119" to "BAHASA INGGERIS",
    "1249" to "SEJARAH",
    "1449" to "MATEMATIK",
    "7302" to "AKUAKULTUR & HAIWAN REKREASI",
    "5405" to "AL-ADAB WA AL-BALAGHAH",
    "5403" to "AL-LUGHAH AL-ARABIAH AL-MU'ASIRAH",
    "5402" to "AL-SYARIAH",
    "2722" to "ALAT MUZIK UTAMA",
    "2733" to "APRESIASI TARI",
    "3768" to "ASAS KELESTARIAN",
    "7205" to "ASUHAN & PENDIDIKAN AWAL KANAK-KANAK",
    "2724" to "AURAL DAN TEORI MUZIK",
    "2361" to "BAHASA ARAB / BAHASA ARAB TINGGI",
    "6351" to "BAHASA CINA",
    "6356" to "BAHASA IBAN",
    "6357" to "BAHASA KADAZANDUSUN",
    "9378" to "BAHASA PUNJABI",
    "6358" to "BAHASA SEMAI",
    "6354" to "BAHASA TAMIL",
    "9221" to "BIBLE KNOWLEDGE",
    "4551" to "BIOLOGI",
    "3767" to "EKONOMI",
    "4531" to "FIZIK",
    "2280" to "GEOGRAFI",
    "7208" to "GERONTOLOGI ASAS DAN GERIATRIK",
    "3771" to "GRAFIK KOMUNIKASI TEKNIKAL",
    "7406" to "HIASAN DALAMAN",
    "5301" to "HIFZ AL QURAN",
    "7202" to "KATERING DAN PENYAJIAN",
    "7103" to "KERJA PAIP DOMESTIK",
    "9216" to "KESUSASTERAAN CINA",
    "2206" to "KESUSASTERAAN INGGERIS",
    "2216" to "KESUSASTERAAN MELAYU KOMUNIKATIF",
    "9217" to "KESUSASTERAAN TAMIL",
    "4541" to "KIMIA",
    "8331" to "KIMPALAN ARKA DAN GAS",
    "2732" to "KOREOGRAFI TARI",
    "2741" to "LAKONAN",
    "7301" to "LANDSKAP DAN NURSERI",
    "2711" to "LUKISAN",
    "3759" to "LUKISAN KEJURUTERAAN",
    "5302" to "MAHARAT AL QURAN",
    "5404" to "MANAHIJ AL-'ULUM AL-ISLAMIAH",
    "3472" to "MATEMATIK TAMBAHAN",
    "7106" to "MENSERVIS AUTOMOBIL",
    "7107" to "MENSERVIS MOTOSIKAL",
    "7109" to "MENSERVIS PERALATAN ELEKTRIK DOMESTIK",
    "7108" to "MENSERVIS PERALATAN PENYEJUKAN & PENYAMANAN UDARA",
    "2716" to "MULTIMEDIA KREATIF",
    "2723" to "MUZIK KOMPUTER",
    "7101" to "PEMBINAAN DOMESTIK",
    "7110" to "PEMBUATAN PERABOT",
    "7203" to "PEMPROSESAN MAKANAN",
    "7104" to "PENDAWAIAN DOMESTIK",
    "5227" to "PENDIDIKAN AL-QURAN DAN AL-SUNNAH",
    "1223" to "PENDIDIKAN ISLAM",
    "1225" to "PENDIDIKAN MORAL",
    "2621" to "PENDIDIKAN MUZIK",
    "2611" to "PENDIDIKAN SENI VISUAL",
    "5228" to "PENDIDIKAN SYARI'AH ISLAMIAH",
    "3761" to "PENGAJIAN KEJURUTERAAN AWAM",
    "3762" to "PENGAJIAN KEJURUTERAAN ELEKTRIK & ELEKTRONIK",
    "3760" to "PENGAJIAN KEJURUTERAAN MEKANIKAL",
    "3754" to "PENGAJIAN KEUSAHAWANAN",
    "7207" to "PENJAGAAN MUKA DAN PENGGAYAAN RAMBUT",
    "2742" to "PENULISAN SKRIP",
    "3766" to "PERNIAGAAN",
    "3729" to "PERTANIAN",
    "3756" to "PRINSIP PERAKAUNAN",
    "7403" to "PRODUKSI MULTIMEDIA",
    "7405" to "PRODUKSI REKA TANDA",
    "2721" to "PRODUKSI SENI PERSEMBAHAN",
    "2715" to "REKA BENTUK GRAFIK",
    "7407" to "REKA BENTUK GRAFIK DIGITAL",
    "2718" to "REKA BENTUK INDUSTRI",
    "2717" to "REKA BENTUK KRAF",
    "3763" to "REKA CIPTA",
    "7201" to "REKAAN DAN JAHITAN PAKAIAN",
    "1511" to "SAINS",
    "3770" to "SAINS KOMPUTER",
    "3769" to "SAINS RUMAH TANGGA",
    "4572" to "SAINS SUKAN",
    "4561" to "SAINS TAMBAHAN",
    "2712" to "SEJARAH DAN PENGURUSAN SENI",
    "2713" to "SENI HALUS 2D",
    "2714" to "SENI HALUS 3D",
    "2743" to "SINOGRAFI",
    "7303" to "TANAMAN MAKANAN",
    "2731" to "TARIAN",
    "5226" to "TASAWWUR ISLAM",
    "5303" to "TURATH AL-QURAN DAN AL-SUNNAH",
    "5305" to "TURATH BAHASA ARAB",
    "5304" to "TURATH DIRASAT ISLAMIAH",
    "5401" to "USUL AL-DIN",
)
