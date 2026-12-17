package my.utem.ftmk.edulaunch.ui

import android.content.Context
import androidx.annotation.StringRes
import java.text.DateFormat
import java.text.ParseException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// Texts shared with the website keep its {name} placeholders (apps/web/lib/i18n), so both languages can put the
// values in their own order and a text can be copied over as it is.

/** Puts each value in place of its {name}. */
fun String.fill(vararg values: Pair<String, Any?>): String =
    values.fold(this) { text, (name, value) -> text.replace("{$name}", value?.toString().orEmpty()) }

fun Context.say(@StringRes id: Int, vararg values: Pair<String, Any?>): String = getString(id).fill(*values)

/** 2 decimals with a point in both languages, as merits and CGPAs are written. */
fun Double.fixed(digits: Int = 2): String = String.format(Locale.ROOT, "%.${digits}f", this)

/** "17 Dis 2026" from a service's timestamp ("2026-12-17T03:20:11.000Z"), in the phone's time zone; null when unreadable. */
fun Context.shortDate(timestamp: String?): String? {
    val date: Date = try {
        SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(timestamp ?: return null)
    } catch (_: ParseException) {
        null
    } ?: return null
    return DateFormat.getDateInstance(DateFormat.MEDIUM, resources.configuration.locales[0]).format(date)
}
