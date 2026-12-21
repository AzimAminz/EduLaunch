package my.utem.ftmk.edulaunch.data

import io.ktor.client.request.accept
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.encodeURLParameter
import io.ktor.http.isSuccess
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import my.utem.ftmk.edulaunch.BuildConfig

// The published catalogue, read through the gateway like the website (apps/web/lib/catalogue/api.ts).
// Everything here is public: students may browse programmes without signing in.

/** One programme in a list (ProgramSummary in packages/contracts). */
data class Programme(
    val id: String,
    val institutionId: String?,
    val name: String,
    /** form4_stream, certificate, skills, foundation, matriculation, stpm, diploma or degree. */
    val studyLevel: String,
    val durationSemesters: Int?,
    val fieldIds: List<String>,
    val necCode: String?,
    val entryRoutes: List<String>,
    val averageMerit: AverageMerit?,
)

data class AverageMerit(val intakeYear: Int, val value: Double)

/** The approved details students may see (ProgramDetail.details). */
data class ProgrammeDetails(
    val programCode: String?,
    val internalCode: String?,
    val faculty: String?,
    val necCode: String?,
    val studyMode: String?,
    val campuses: List<String>,
    val hasInterview: Boolean,
    val isStem: Boolean,
    val isTvet: Boolean,
    val bumiputeraOnly: Boolean,
    val jointDegree: Boolean,
    val feeder: Boolean,
    val careers: List<String>,
    val fees: String?,
    val note: String?,
    val sourceUrl: String?,
)

data class ProgrammePage(val items: List<Programme>, val total: Int, val page: Int, val pageSize: Int) {
    val hasMore: Boolean get() = page * pageSize < total
}

/** [type]: public_university, private_university, polytechnic, community_college, matriculation_college, vocational_college, skills_institute or private_college. */
data class Institution(val id: String, val name: String, val shortName: String?, val type: String = "", val websiteUrl: String? = null)

data class Field(val id: String, val name: String, val nameEn: String?) {
    fun label(english: Boolean) = if (english && nameEn != null) nameEn else name
}

data class NecField(val code: String, val name: String)

/** One published requirement: the rules for one entry route, as the official source words them. */
data class Requirement(val entryRoute: String, val sourceCategory: String?, val lines: List<String>) {
    /** Sample requirements from the seed start with "[Contoh]", so nobody takes them for real ones. */
    val isSample: Boolean get() = lines.any { it.startsWith(SAMPLE_MARK) }
}

const val SAMPLE_MARK = "[Contoh]"

/** Universities, fields and NEC fields: they change rarely, so the app keeps them for a few minutes. */
data class Reference(val institutions: List<Institution>, val fields: List<Field>, val necFields: List<NecField>) {
    fun institution(id: String?) = institutions.find { it.id == id }
    fun fieldsOf(programme: Programme) = programme.fieldIds.mapNotNull { id -> fields.find { it.id == id } }
    fun necName(code: String?) = necFields.find { it.code == code }?.name
}

/** What the student is looking for; empty means everything. */
data class ProgrammeFilter(
    val query: String? = null,
    val institutionId: String? = null,
    val fieldId: String? = null,
    val studyLevel: String? = null,
) {
    val isEmpty: Boolean get() = query.isNullOrBlank() && institutionId == null && fieldId == null && studyLevel == null

    fun toQuery(page: Int, pageSize: Int): String = buildList {
        add("page=$page")
        add("pageSize=$pageSize")
        query?.trim()?.takeIf { it.isNotEmpty() }?.let { add("q=${it.take(100).encodeURLParameter()}") }
        institutionId?.let { add("institutionId=$it") }
        fieldId?.let { add("fieldId=$it") }
        studyLevel?.let { add("studyLevel=$it") }
    }.joinToString("&")
}

/** A subject in the official list (SubjectSummary in packages/contracts), for one qualification's grades. */
data class Subject(
    val id: String,
    val name: String,
    val nameEn: String?,
    val aliases: List<String>,
    val qualification: String,
    val category: String?,
    val isMandatory: Boolean,
) {
    fun label(english: Boolean) = if (english && !nameEn.isNullOrBlank()) nameEn else name
}

object CatalogueApi {
    const val PAGE_SIZE = 20
    private const val REFERENCE_MINUTES = 10

    private var reference: Reference? = null
    private var referenceAt = 0L
    private var translations: Map<String, String>? = null
    private var subjects: List<Subject>? = null

    suspend fun programmes(filter: ProgrammeFilter, page: Int = 1): ProgrammePage =
        parseProgrammePage(get("/programmes?${filter.toQuery(page, PAGE_SIZE)}"))

    /** Throws [ApiException] 404 when the programme does not exist or is not published. */
    suspend fun programme(id: String): Pair<Programme, ProgrammeDetails> = parseProgrammeDetail(get("/programmes/$id"))

    suspend fun requirements(programmeId: String): List<Requirement> =
        parseRequirements(get("/requirements/published?programIds=$programmeId"))

    suspend fun reference(): Reference {
        val now = System.currentTimeMillis()
        reference?.takeIf { now - referenceAt < REFERENCE_MINUTES * 60_000L }?.let { return it }
        val necFields = runCatching { parseNecFields(get("/nec-fields")) }.getOrDefault(emptyList())
        return Reference(parseInstitutions(get("/institutions")), parseFields(get("/fields")), necFields).also {
            reference = it
            referenceAt = now
        }
    }

    /**
     * Turns the official BM wording (programme names, requirement sentences) into English when a translation was
     * approved. In Bahasa Melayu, or when the translations cannot be read, the text stays as the source wrote it.
     */
    suspend fun translator(english: Boolean): (String) -> String {
        if (!english) return { it }
        val known = translations ?: runCatching { parseTranslations(get("/translations")) }.getOrNull()?.also { translations = it }
        return { text -> known?.get(text) ?: text }
    }

    /** Every official subject, all qualifications (a short list, kept for the app's run). */
    suspend fun subjects(): List<Subject> = subjects ?: parseSubjects(get("/subjects")).also { subjects = it }

    /** Exploration activities that have content. */
    suspend fun activities(): List<ActivitySummary> = parseActivities(get("/activities"))

    /** One activity with its steps; [ApiException] 404 when it does not exist or has no content. */
    suspend fun activity(id: String): ActivityDetail = parseActivity(get("/activities/$id"))

    /** Careers MASCO 2020 links to a NEC field of study, with KESUMA's starting salaries. */
    suspend fun careers(necCode: String): Careers = parseCareers(get("/careers?nec=$necCode"))

    private suspend fun get(path: String): String {
        val response = Backend.http.get("${BuildConfig.GATEWAY_URL}/api/catalogue$path") { accept(ContentType.Application.Json) }
        if (!response.status.isSuccess()) throw ApiException(response.status.value, path)
        return response.bodyAsText()
    }
}

// Parsing is kept apart from the calls so it can be tested without a server.

private val json = Json { ignoreUnknownKeys = true }

private fun JsonObject.text(key: String): String? = (this[key] as? JsonElement)?.takeIf { it !is JsonNull }?.jsonPrimitive?.contentOrNull
private fun JsonObject.int(key: String): Int? = this[key]?.takeIf { it !is JsonNull }?.jsonPrimitive?.intOrNull
private fun JsonObject.flag(key: String): Boolean = this[key]?.takeIf { it !is JsonNull }?.jsonPrimitive?.booleanOrNull ?: false
private fun JsonObject.texts(key: String): List<String> =
    (this[key] as? JsonArray)?.mapNotNull { it.takeIf { e -> e !is JsonNull }?.jsonPrimitive?.contentOrNull } ?: emptyList()

private fun parseArray(body: String) = json.parseToJsonElement(body).jsonArray.map { it.jsonObject }

fun parseProgramme(o: JsonObject) = Programme(
    id = o.text("id")!!,
    institutionId = o.text("institutionId"),
    name = o.text("name").orEmpty(),
    studyLevel = o.text("studyLevel").orEmpty(),
    durationSemesters = o.int("durationSemesters"),
    fieldIds = o.texts("fieldIds"),
    necCode = o.text("necCode"),
    entryRoutes = o.texts("entryRoutes"),
    averageMerit = (o["averageMerit"] as? JsonObject)?.let { m ->
        val year = m.int("intakeYear")
        val value = m["value"]?.jsonPrimitive?.doubleOrNull
        if (year != null && value != null) AverageMerit(year, value) else null
    },
)

fun parseProgrammePage(body: String): ProgrammePage {
    val o = json.parseToJsonElement(body).jsonObject
    return ProgrammePage(
        items = o["items"]!!.jsonArray.map { parseProgramme(it.jsonObject) },
        total = o.int("total") ?: 0,
        page = o.int("page") ?: 1,
        pageSize = o.int("pageSize") ?: CatalogueApi.PAGE_SIZE,
    )
}

fun parseProgrammeDetail(body: String): Pair<Programme, ProgrammeDetails> {
    val o = json.parseToJsonElement(body).jsonObject
    val d = o["details"]?.jsonObject ?: JsonObject(emptyMap())
    return parseProgramme(o) to ProgrammeDetails(
        programCode = d.text("programCode"),
        internalCode = d.text("internalCode"),
        faculty = d.text("faculty"),
        necCode = d.text("necCode"),
        studyMode = d.text("studyMode"),
        campuses = d.texts("campuses"),
        hasInterview = d.flag("hasInterview"),
        isStem = d.flag("isStem"),
        isTvet = d.flag("isTvet"),
        bumiputeraOnly = d.flag("bumiputeraOnly"),
        jointDegree = d.flag("jointDegree"),
        feeder = d.flag("feeder"),
        careers = d.texts("careers"),
        fees = d.text("fees"),
        note = d.text("note"),
        sourceUrl = d.text("sourceUrl"),
    )
}

/** Each requirement's official sentences in order, once each (rules of one "ATAU" group share one sentence). */
fun parseRequirements(body: String): List<Requirement> = parseArray(body).map { r ->
    val rules = (r["rules"] as? JsonArray)?.map { it.jsonObject } ?: emptyList()
    Requirement(
        entryRoute = r.text("entryRoute").orEmpty(),
        sourceCategory = r.text("sourceCategory"),
        lines = rules.sortedWith(compareBy({ it.int("orGroup") ?: 0 }, { it.int("position") ?: 0 }))
            .mapNotNull { it.text("officialText")?.trim()?.takeIf(String::isNotEmpty) }
            .distinct(),
    )
}

fun parseInstitutions(body: String) = parseArray(body).map { Institution(it.text("id")!!, it.text("name").orEmpty(), it.text("shortName"), it.text("type").orEmpty(), it.text("websiteUrl")) }
fun parseFields(body: String) = parseArray(body).map { Field(it.text("id")!!, it.text("name").orEmpty(), it.text("nameEn")) }
fun parseSubjects(body: String) = parseArray(body).map {
    Subject(it.text("id")!!, it.text("name").orEmpty(), it.text("nameEn"), it.texts("aliases"), it.text("qualification").orEmpty(), it.text("category"), it.flag("isMandatory"))
}
fun parseNecFields(body: String) = parseArray(body).map { NecField(it.text("code").orEmpty(), it.text("name").orEmpty()) }

/** BM source → English, for the BM texts that have an English translation. */
fun parseTranslations(body: String): Map<String, String> = parseArray(body)
    .filter { it.text("sourceLanguage") == "ms" }
    .mapNotNull { t -> t.text("source")?.let { s -> t.text("translated")?.let { s to it } } }
    .toMap()

/** The sentence without the sample mark, for showing; translations carry it as "[Example]". */
fun String.withoutSampleMark(): String = replace(Regex("""^\s*\[(Contoh|Example)]\s*"""), "").trim()
