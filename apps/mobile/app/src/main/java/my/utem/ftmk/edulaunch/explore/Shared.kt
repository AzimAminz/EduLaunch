package my.utem.ftmk.edulaunch.explore

import android.content.Context
import android.util.Log
import android.widget.LinearLayout
import android.widget.Toast
import androidx.annotation.StringRes
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.Eligibility
import my.utem.ftmk.edulaunch.data.Programme
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.data.TOO_MANY_SAVED
import my.utem.ftmk.edulaunch.system.SessionExpiredActivity
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.openOnce

// What the programme screens share (explore, eligibility, recommendations, merit, saved, compare): how they load,
// the names of levels and routes, and the save button.

/** A screen that reads from the services: what it shows while loading, after a failure, and once the answer is in. */
internal sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Failed(val offline: Boolean, val notFound: Boolean = false) : Load<Nothing>
    data class Ready<T>(val value: T) : Load<T>
}

internal val <T> Load<T>.ready: T? get() = (this as? Load.Ready)?.value

/**
 * Runs [read] for a screen; failures become [Load.Failed] (no network, a missing programme, or anything else), and a
 * session that has ended opens "Sesi anda telah tamat". With [quietly] the screen keeps what it shows until the new
 * answer is in, and keeps it when there is none: for reading again when the student comes back to it.
 */
internal fun <T> AppCompatActivity.loadInto(read: suspend CoroutineScope.() -> T, quietly: Boolean = false, show: (Load<T>) -> Unit) {
    if (!quietly) show(Load.Loading)
    lifecycleScope.launch {
        val result = try {
            Load.Ready(coroutineScope { read() })
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Load", "Could not load the screen", e)
            if ((e as? ApiException)?.status == 401) openOnce(SessionExpiredActivity::class.java)
            if (quietly) return@launch
            Load.Failed(offline = e is IOException, notFound = (e as? ApiException)?.status == 404)
        }
        show(result)
    }
}

/** Reads something a screen can do without: null when it cannot be read. */
internal fun <T> CoroutineScope.optional(read: suspend () -> T): Deferred<T?> = async {
    try {
        read()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Load", "Left out a part of the screen", e)
        null
    }
}

/** The loading line, or the failure note with "Cuba lagi"; true when the screen has nothing else to show. */
internal fun Blocks.waiting(state: Load<*>, @StringRes loading: Int = R.string.catalogue_loading, @StringRes error: Int = R.string.catalogue_error_title, retry: () -> Unit): Boolean = when (state) {
    Load.Loading -> {
        intro(loading)
        true
    }
    is Load.Failed -> {
        card(Tone.CREAM, radius = 16, padding = 16, innerGap = 6) {
            text(str(if (state.offline) R.string.catalogue_offline_title else error), 16f, R.font.outfit_semibold)
            intro(if (state.offline) R.string.catalogue_offline_body else R.string.catalogue_error_body, 14f)
        }
        button(R.string.catalogue_retry, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { retry() }
        true
    }
    is Load.Ready -> false
}

// ---- Names ----

internal val Context.english: Boolean get() = resources.configuration.locales[0].language == "en"

/** The catalogue's study levels, in the order students meet them. */
internal val studyLevels = listOf("form4_stream", "certificate", "skills", "foundation", "matriculation", "stpm", "diploma", "degree")

@StringRes
internal fun levelName(level: String): Int = when (level) {
    "form4_stream" -> R.string.study_level_form4_stream
    "certificate" -> R.string.study_level_certificate
    "skills" -> R.string.study_level_skills
    "foundation" -> R.string.study_level_foundation
    "matriculation" -> R.string.study_level_matriculation
    "stpm" -> R.string.study_level_stpm
    "diploma" -> R.string.study_level_diploma
    else -> R.string.study_level_degree
}

/** The route's name ("Lepasan SPM"), or the raw code when the app does not know it yet. */
internal fun Context.routeName(route: String): String = when (route) {
    "form3" -> R.string.route_form3
    "spm" -> R.string.route_spm
    "sijil" -> R.string.route_sijil
    "svm" -> R.string.route_svm
    "skm" -> R.string.route_skm
    "stpm" -> R.string.route_stpm
    "a_level" -> R.string.route_a_level
    "matrikulasi" -> R.string.route_matrikulasi
    "diploma" -> R.string.route_diploma
    "dvm" -> R.string.route_dvm
    "dkm" -> R.string.route_dkm
    else -> null
}?.let(::getString) ?: route

internal fun Context.modeName(mode: String): String = when (mode) {
    "conventional" -> R.string.mode_conventional
    "work_based" -> R.string.mode_work_based
    "distance" -> R.string.mode_distance
    else -> null
}?.let(::getString) ?: mode

internal fun formatYears(semesters: Int): String = if (semesters % 2 == 0) "${semesters / 2}" else "${semesters / 2}.5"

/** "8 semesters (± 4 years)", with "1 year" for a two-semester programme. */
internal fun Context.semestersText(semesters: Int): String = formatYears(semesters).let { y ->
    if (y == "1") getString(R.string.detail_semesters_one_year, semesters) else getString(R.string.detail_semesters, semesters, y)
}

/** "Universiti Contoh A · Diploma · 3 tahun": where, what level and how long. Streams are run by schools. */
internal fun Context.programmeMeta(reference: Reference?, institutionId: String?, studyLevel: String, semesters: Int?, withInstitution: Boolean = true): String = listOfNotNull(
    when {
        !withInstitution -> null
        institutionId == null -> getString(R.string.catalogue_stream_provider)
        else -> reference?.institution(institutionId)?.name
    },
    getString(levelName(studyLevel)),
    semesters?.let { formatYears(it).let { y -> if (y == "1") getString(R.string.catalogue_one_year) else getString(R.string.catalogue_years, y) } },
).joinToString("  ·  ")

internal fun Context.programmeMeta(p: Programme, reference: Reference?, withInstitution: Boolean = true): String =
    programmeMeta(reference, p.institutionId, p.studyLevel, p.durationSemesters, withInstitution)

/** The interest type's name ("Penyiasat"), or its letter when unknown. */
internal fun Context.interestName(type: Char): String = when (type) {
    'R' -> R.string.riasec_r
    'I' -> R.string.riasec_i
    'A' -> R.string.riasec_a
    'S' -> R.string.riasec_s
    'E' -> R.string.riasec_e
    'C' -> R.string.riasec_c
    else -> null
}?.let(::getString) ?: type.toString()

@StringRes
internal fun statusName(status: Eligibility): Int = when (status) {
    Eligibility.ELIGIBLE -> R.string.rec_status_eligible
    Eligibility.ALMOST -> R.string.rec_status_almost
    Eligibility.NOT_YET -> R.string.rec_status_not_yet
}

/** "Layak" in mint, "Hampir layak" in cream, "Belum layak" in light red. */
internal fun Eligibility.tone(): Tone = when (this) {
    Eligibility.ELIGIBLE -> Tone.MINT
    Eligibility.ALMOST -> Tone.CREAM
    Eligibility.NOT_YET -> Tone.RED_SOFT
}

internal fun Blocks.statusChip(status: Eligibility, suffix: String = "") =
    ChipSpec(str(statusName(status)) + suffix, status.tone(), semibold = true, sizeSp = 12f, padH = 9, padV = 5)

/** A card that points to the one thing missing: a heading, a line and a button. */
internal fun Blocks.prompt(title: String, body: String, action: String?, onClick: () -> Unit = {}) = card(Tone.CREAM, radius = 16, padding = 16, innerGap = 6) {
    text(title, 16f, R.font.outfit_semibold)
    intro(body, 14f)
    action?.let { button(it, R.drawable.ic_arrow_right, iconAtEnd = true, top = 12) { onClick() } }
}

// ---- Saving ----

/**
 * "Simpan" / "Disimpan": saves the programme for the account, so the website shows it too. The label changes at once
 * and goes back if the service refuses.
 */
internal fun Blocks.saveButton(programmeId: String, saved: Boolean, top: Int = gap, onChange: (Boolean) -> Unit = {}): MaterialButton {
    var on = saved
    lateinit var button: MaterialButton
    fun show() {
        button.setText(if (on) R.string.saved_button_saved else R.string.saved_button_save)
        button.setIconResource(if (on) R.drawable.ic_tick else R.drawable.ic_action_bookmark)
        button.isSelected = on
    }
    button = button(R.string.saved_button_save, R.drawable.ic_action_bookmark, style = ButtonStyle.OUTLINED, top = top) {
        on = !on
        show()
        button.isEnabled = false
        activity.lifecycleScope.launch {
            try {
                ProfileApi.setSaved(programmeId, on)
                onChange(on)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("Saved", "Could not save the programme", e)
                on = !on
                show()
                val full = (e as? ApiException)?.code == TOO_MANY_SAVED
                Toast.makeText(activity, if (full) R.string.saved_button_limit else R.string.saved_button_error, Toast.LENGTH_LONG).show()
            } finally {
                button.isEnabled = true
            }
        }
    }
    show()
    return button
}

/** Two buttons sharing a line, with smaller labels so both fit. */
internal fun Blocks.buttonPair(first: MaterialButton, second: MaterialButton, top: Int = gap): LinearLayout {
    listOf(first, second).forEach { it.textSize = 15f; it.iconPadding = dp(6); it.setPadding(dp(4), 0, dp(4), 0) }
    return row(first, second, top = top)
}
