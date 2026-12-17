package my.utem.ftmk.edulaunch.merit

import android.content.Context
import androidx.core.content.edit
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.MeritInputs
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.meritInputs

/**
 * The co-curricular mark last set in Merit Lab, remembered on this phone only (the website keeps its own in the
 * browser); programme pages compare with the same mark. Full marks until the student sets one.
 */
object MeritStore {
    private const val FILE = "merit"
    private const val KEY = "cocurricular"

    fun load(context: Context): Double =
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(KEY, null)?.toDoubleOrNull()?.coerceIn(0.0, 10.0) ?: 10.0

    fun save(context: Context, mark: Double) {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit { putString(KEY, mark.coerceIn(0.0, 10.0).toString()) }
    }

    /** Forgets the mark when the student signs out. */
    fun clear(context: Context) {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit { clear() }
    }
}

/** Reads what the student's merit is worked out from, with subject names in the app's language. */
suspend fun loadMeritInputs(context: Context): MeritInputs = coroutineScope {
    val english = context.resources.configuration.locales[0].language == "en"
    val me = async { ProfileApi.me() }
    val records = async { ProfileApi.records() }
    val subjects = async { CatalogueApi.subjects() }
    meritInputs(me.await(), records.await(), subjects.await(), MeritStore.load(context)) { it.label(english) }
}
