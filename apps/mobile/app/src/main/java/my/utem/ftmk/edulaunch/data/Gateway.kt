package my.utem.ftmk.edulaunch.data

import io.ktor.client.plugins.timeout
import io.ktor.client.request.accept
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpMethod
import io.ktor.http.content.TextContent
import io.ktor.http.isSuccess
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import my.utem.ftmk.edulaunch.BuildConfig

/**
 * The gateway refused or failed a request ([status] 401 = not signed in, 503 = a service is down). [code] is the
 * service's own word for a broken rule, such as "too_many_saved".
 */
class ApiException(val status: Int, path: String, val code: String? = null) : Exception("Gateway answered $status for $path")

/** Calls the gateway at [path] (after /api) as the signed-in student and returns the answer's body. */
internal suspend fun studentCall(method: HttpMethod, path: String, body: JsonObject? = null, timeoutMillis: Long? = null): String {
    val token = Backend.auth.currentAccessTokenOrNull() ?: throw ApiException(401, path)
    val response = Backend.http.request("${BuildConfig.GATEWAY_URL}/api$path") {
        this.method = method
        timeoutMillis?.let { timeout { requestTimeoutMillis = it; socketTimeoutMillis = it } }
        bearerAuth(token)
        accept(ContentType.Application.Json)
        if (body != null) setBody(TextContent(body.toString(), ContentType.Application.Json))
    }
    val text = response.bodyAsText()
    if (!response.status.isSuccess()) throw ApiException(response.status.value, path, errorCode(text))
    return text
}

/** The `code` of a service's `{ code, message }` error, if it sent one. */
internal fun errorCode(body: String): String? =
    runCatching { ((Json.parseToJsonElement(body) as JsonObject)["code"] as? JsonPrimitive)?.contentOrNull }.getOrNull()
