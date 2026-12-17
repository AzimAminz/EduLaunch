package my.utem.ftmk.edulaunch.data

import io.ktor.http.HttpMethod
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import my.utem.ftmk.edulaunch.onboarding.LevelChoice

/** The student's profile, as `GET /api/profile/me` returns it (the parts the app uses so far). */
data class Me(val educationLevel: String?, val formYear: Int? = null, val higherQualification: String? = null)

/** The profile service, through the gateway, as the signed-in student (like apps/web/lib/profile/api.ts). */
object ProfileApi {
    /** Also creates the profile on the first call after sign-up. */
    suspend fun me(): Me = parseMe(call(HttpMethod.Get, "/me"))

    suspend fun setEducationLevel(choice: LevelChoice) {
        call(HttpMethod.Patch, "/me/education-level", choice.toJson())
        RecommendationApi.outdated = true
    }

    /** The student's record of one kind (one form year for school grades and SPM targets), or null before the first save. */
    suspend fun currentRecord(qualification: String, kind: String, examYear: Int?): AcademicRecord? {
        val year = examYear?.let { "&examYear=$it" }.orEmpty()
        return parseCurrentRecord(call(HttpMethod.Get, "/me/records/current?qualification=$qualification&kind=$kind$year"))
    }

    /** Saves the whole results table (creating the record the first time) and confirms it. */
    suspend fun saveCurrentRecord(save: RecordSave): AcademicRecord =
        parseRecord(Json.parseToJsonElement(call(HttpMethod.Put, "/me/records/current", save.toJson())).jsonObject)
            .also { RecommendationApi.outdated = true }

    /** Every record the student has, newest first. */
    suspend fun records(): List<AcademicRecord> = parseRecords(call(HttpMethod.Get, "/me/records"))

    /** The programmes the student saved, on the website or here, newest first. */
    suspend fun savedProgrammes(): List<SavedProgramme> = parseSavedProgrammes(call(HttpMethod.Get, "/me/saved-programmes"))

    /** Saves or unsaves a programme. Throws [ApiException] with code [TOO_MANY_SAVED] past the service's limit. */
    suspend fun setSaved(programmeId: String, saved: Boolean) {
        call(if (saved) HttpMethod.Put else HttpMethod.Delete, "/me/saved-programmes/$programmeId")
    }

    /** How far the student is with the interest test, and its result. */
    suspend fun interests(): Interests = parseInterests(call(HttpMethod.Get, "/me/interest-test"))

    private suspend fun call(method: HttpMethod, path: String, body: JsonObject? = null): String =
        studentCall(method, "/profile$path", body)
}

/** The service's word for "this student already saved as many programmes as allowed". */
const val TOO_MANY_SAVED = "too_many_saved"

/** A programme the student follows; [savedAt] is the service's timestamp (ISO 8601, UTC). */
data class SavedProgramme(val programmeId: String, val savedAt: String?)

/** The interest test so far: [types] are the result's letters, strongest first ("IRC"), empty before a result. */
data class Interests(val types: List<Char>, val answered: Int, val total: Int) {
    val done: Boolean get() = types.isNotEmpty()
}

fun parseSavedProgrammes(body: String): List<SavedProgramme> = Json.parseToJsonElement(body).jsonArray.map { it.jsonObject }
    .map { SavedProgramme(it["programId"]!!.jsonPrimitive.content, it["savedAt"]?.jsonPrimitive?.contentOrNull) }
    .sortedByDescending { it.savedAt.orEmpty() } // ISO timestamps sort as text

fun parseInterests(body: String): Interests {
    val test = Json.parseToJsonElement(body).jsonObject
    return Interests(
        types = (test["result"] as? JsonObject)?.get("code")?.jsonPrimitive?.contentOrNull.orEmpty().toList(),
        answered = (test["answers"] as? JsonObject)?.size ?: 0,
        total = (test["questions"] as? JsonArray)?.size ?: 0,
    )
}

fun parseMe(json: String): Me {
    val me = Json.parseToJsonElement(json).jsonObject
    fun text(key: String) = me[key]?.jsonPrimitive?.contentOrNull
    return Me(
        educationLevel = text("educationLevel"),
        formYear = text("formYear")?.toIntOrNull(),
        higherQualification = text("higherQualification"),
    )
}

/** The body of `PATCH /api/profile/me/education-level` (LevelBody in services/profile). */
fun LevelChoice.toJson(): JsonObject = buildJsonObject {
    put("level", level.apiValue)
    put("formYear", formYear)
    put("higherQualification", qualification?.apiValue)
}
