package my.utem.ftmk.edulaunch.data

import io.ktor.http.HttpMethod
import kotlinx.coroutines.async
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

    /** The whole interest test: questions, answers so far, where the student was, and the last result. */
    suspend fun interestTest(): InterestTest = parseInterestTest(call(HttpMethod.Get, "/me/interest-test"))

    /** Saves one answer (0–4) and/or where the student is, so another device carries on in place. */
    suspend fun saveInterest(answer: Pair<String, Int>?, current: Int, flags: List<String>) {
        if (answer != null) call(HttpMethod.Put, "/me/interest-test/answers", interestAnswerBody(answer.first, answer.second))
        call(HttpMethod.Put, "/me/interest-test/progress", interestProgressBody(current, flags))
    }

    /** Works the result out from the saved answers. Throws [ApiException] 422 while some are still empty. */
    suspend fun submitInterestTest() {
        call(HttpMethod.Post, "/me/interest-test/submit")
        RecommendationApi.outdated = true
    }

    /** Clears the answers to take the test again; the last result stays until the new one is worked out. */
    suspend fun restartInterestTest() {
        call(HttpMethod.Delete, "/me/interest-test/answers")
    }

    /** The exploration activities the student finished. */
    suspend fun activityAttempts(): List<ActivityAttempt> = parseActivityAttempts(call(HttpMethod.Get, "/me/activities"))

    /** Saves a finished activity. Throws [ApiException] with code [TOO_MANY_ACTIVITIES] past the service's limit. */
    suspend fun finishActivity(activityId: String, rating: Int, reflection: String) {
        call(HttpMethod.Put, "/me/activities/$activityId", activityBody(rating, reflection))
        RecommendationApi.outdated = true
    }

    /** The study and career plan saved from the roadmap. */
    suspend fun plan(): Plan = parsePlan(call(HttpMethod.Get, "/me/roadmap"))

    suspend fun savePlan(steps: List<PlanStep>) {
        call(HttpMethod.Put, "/me/roadmap", planBody(steps))
    }

    /** School, date of birth and when a parent agreed (settings). */
    suspend fun details(): Details = parseDetails(call(HttpMethod.Get, "/me/details"))

    /** Throws [ApiException] 400 for an impossible date of birth (for example in the future). */
    suspend fun updateDetails(schoolName: String?, dateOfBirth: String?): Details = parseDetails(call(HttpMethod.Patch, "/me/details", buildJsonObject {
        put("schoolName", schoolName)
        put("dateOfBirth", dateOfBirth)
    }))

    /** Records that a parent or guardian agreed (students under 18). */
    suspend fun giveParentConsent(): Details = parseDetails(call(HttpMethod.Post, "/me/parent-consent"))

    /** Which notices the student wants. */
    suspend fun noticePrefs(): NoticePrefs = parseNoticePrefs(call(HttpMethod.Get, "/me/notifications"))

    suspend fun setNoticePrefs(prefs: NoticePrefs): NoticePrefs = parseNoticePrefs(call(HttpMethod.Patch, "/me/notifications", buildJsonObject {
        put("requirementChanges", prefs.requirementChanges)
        put("resultReleases", prefs.resultReleases)
    }))

    /** Deletes the account and everything in it, for good (after the password was checked). */
    suspend fun deleteAccount() {
        call(HttpMethod.Delete, "/me")
    }

    private suspend fun call(method: HttpMethod, path: String, body: JsonObject? = null): String =
        studentCall(method, "/profile$path", body)
}

/** [dateOfBirth] is "YYYY-MM-DD"; [parentConsentAt] an ISO timestamp. */
data class Details(val schoolName: String?, val dateOfBirth: String?, val parentConsentAt: String?)

data class NoticePrefs(val requirementChanges: Boolean, val resultReleases: Boolean)

fun parseDetails(body: String): Details {
    val o = Json.parseToJsonElement(body).jsonObject
    fun text(key: String) = o[key]?.takeIf { it !is kotlinx.serialization.json.JsonNull }?.jsonPrimitive?.contentOrNull
    return Details(text("schoolName"), text("dateOfBirth")?.take(10), text("parentConsentAt"))
}

fun parseNoticePrefs(body: String): NoticePrefs {
    val o = Json.parseToJsonElement(body).jsonObject
    fun flag(key: String) = o[key]?.jsonPrimitive?.contentOrNull?.toBooleanStrictOrNull() ?: true
    return NoticePrefs(flag("requirementChanges"), flag("resultReleases"))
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

/**
 * "Download my data": everything EduLaunch keeps about the student, as one JSON file (their right of access under
 * the PDPA), gathered with their own session as the website's /tetapan/data does.
 */
suspend fun exportMyData(id: String?, email: String?, name: String?): String = kotlinx.coroutines.coroutineScope {
    fun read(path: String, needed: Boolean = false) = async {
        try {
            Json.parseToJsonElement(studentCall(HttpMethod.Get, path))
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (e: Exception) {
            if (needed) throw e
            kotlinx.serialization.json.JsonNull
        }
    }
    val me = read("/profile/me", needed = true)
    val details = read("/profile/me/details")
    val records = read("/profile/me/records", needed = true)
    val saved = read("/profile/me/saved-programmes")
    val prefs = read("/profile/me/notifications")
    val roadmap = read("/profile/me/roadmap")
    val interest = read("/profile/me/interest-test")
    val questions = read("/engagement/tickets/mine")
    val notices = read("/engagement/me/notifications")
    val pretty = Json { prettyPrint = true }
    pretty.encodeToString(JsonObject.serializer(), buildJsonObject {
        put("exportedAt", java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }.format(java.util.Date()))
        put("account", buildJsonObject { put("id", id); put("email", email); put("name", name) })
        put("profile", buildJsonObject {
            (me.await() as? JsonObject)?.let { m -> listOf("educationLevel", "formYear", "higherQualification").forEach { k -> m[k]?.let { put(k, it) } } }
            (details.await() as? JsonObject)?.forEach { (k, v) -> put(k, v) }
        })
        put("academicRecords", records.await())
        put("savedProgrammes", saved.await())
        put("notificationPreferences", prefs.await())
        put("roadmap", (roadmap.await() as? JsonObject)?.get("steps") ?: kotlinx.serialization.json.JsonNull)
        put("interestTest", interest.await())
        put("supportQuestions", questions.await())
        put("notices", notices.await())
    })
}
