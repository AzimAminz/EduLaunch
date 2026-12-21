package my.utem.ftmk.edulaunch.home

import android.app.DatePickerDialog
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.text.InputFilter
import android.text.InputType
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.os.LocaleListCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.materialswitch.MaterialSwitch
import java.util.Calendar
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.MainActivity
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.auth.AccountService
import my.utem.ftmk.edulaunch.auth.AuthError
import my.utem.ftmk.edulaunch.auth.AuthValidation
import my.utem.ftmk.edulaunch.data.AcademicRecord
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Details
import my.utem.ftmk.edulaunch.data.EngagementApi
import my.utem.ftmk.edulaunch.data.Me
import my.utem.ftmk.edulaunch.data.MeritBasis
import my.utem.ftmk.edulaunch.data.MeritInputs
import my.utem.ftmk.edulaunch.data.NoticePrefs
import my.utem.ftmk.edulaunch.data.Notice
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.Subject
import my.utem.ftmk.edulaunch.data.TOO_MANY_OPEN
import my.utem.ftmk.edulaunch.data.Ticket
import my.utem.ftmk.edulaunch.data.exportMyData
import my.utem.ftmk.edulaunch.data.merit
import my.utem.ftmk.edulaunch.documents.DocumentsActivity
import my.utem.ftmk.edulaunch.explore.Load
import my.utem.ftmk.edulaunch.explore.english
import my.utem.ftmk.edulaunch.explore.loadInto
import my.utem.ftmk.edulaunch.explore.openProgramme
import my.utem.ftmk.edulaunch.explore.optional
import my.utem.ftmk.edulaunch.explore.ready
import my.utem.ftmk.edulaunch.explore.waiting
import my.utem.ftmk.edulaunch.merit.MeritLabActivity
import my.utem.ftmk.edulaunch.merit.MeritStore
import my.utem.ftmk.edulaunch.merit.loadMeritInputs
import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import my.utem.ftmk.edulaunch.onboarding.LevelStore
import my.utem.ftmk.edulaunch.onboarding.Qualification
import my.utem.ftmk.edulaunch.onboarding.toLevelChoice
import my.utem.ftmk.edulaunch.system.SessionExpiredActivity
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.enableWhen
import my.utem.ftmk.edulaunch.ui.fill
import my.utem.ftmk.edulaunch.ui.fixed
import my.utem.ftmk.edulaunch.ui.messageFor
import my.utem.ftmk.edulaunch.ui.openFresh
import my.utem.ftmk.edulaunch.ui.openOnce
import my.utem.ftmk.edulaunch.ui.shortDate

// The student's own pages, as the website has them: "Kemas kini" (notices), "Profil saya" (what the profile holds),
// "Tetapan" (account, security, notices, privacy) and "Bantuan" (common questions, and questions to the team).

/** Runs a change for a screen; true when it worked. A session that ended opens "Sesi anda telah tamat". */
private suspend fun AppCompatActivity.attempt(block: suspend () -> Unit): Exception? = try {
    block()
    null
} catch (e: CancellationException) {
    throw e
} catch (e: Exception) {
    if ((e as? ApiException)?.status == 401) openOnce(SessionExpiredActivity::class.java)
    e
}

private fun Context.toast(text: Int) = Toast.makeText(this, text, Toast.LENGTH_SHORT).show()

// ---- Updates ----

/** Figma: M / Kemas kini yang berkaitan. The student's notices, newest first, unread ones marked. */
class UpdatesActivity : BlockActivity(Tab.HOME, gap = 12) {
    private class Shown(val notices: List<Notice>, val names: Map<String, String>)

    private var state: Load<Shown> = Load.Loading

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onRestart() {
        super.onRestart()
        load(quietly = true)
    }

    private fun load(quietly: Boolean = false) = loadInto({
        val english = english
        val notices = EngagementApi.notices()
        val tr = CatalogueApi.translator(english)
        val ids = notices.mapNotNull { it.programmeId }.distinct()
        val names = ids.map { id -> optional { id to tr(CatalogueApi.programme(id).first.name) } }.mapNotNull { it.await() }.toMap()
        Shown(notices, names)
    }, quietly) { state = it; rebuild(); refreshNoticeBadge() }

    override fun Blocks.build() {
        eyebrow(R.string.updates_eyebrow)
        title(R.string.updates_title)
        if (waiting(state, R.string.updates_loading, R.string.updates_unavailable) { load() }) return
        val s = state.ready ?: return
        val unread = s.notices.count { it.unread }
        intro(when {
            unread > 0 -> say(R.string.updates_unread_count, "count" to unread)
            s.notices.isNotEmpty() -> str(R.string.updates_all_read)
            else -> str(R.string.updates_intro)
        })
        if (unread > 0) button(R.string.updates_mark_all, R.drawable.ic_action_check, style = ButtonStyle.OUTLINED, radius = 14) {
            lifecycleScope.launch { if (attempt { EngagementApi.markAllRead() } == null) load(quietly = true) else toast(R.string.updates_mark_failed) }
        }
        if (s.notices.isEmpty()) {
            card(radius = 18, padding = 18, innerGap = 8) {
                text(str(R.string.updates_empty_title), 19f, R.font.outfit_bold)
                intro(R.string.updates_empty_body, 14f)
                button(R.string.tool_saved, R.drawable.ic_action_bookmark, radius = 14) { openOnce(SavedActivity::class.java) }
            }
        }
        s.notices.forEach { notice(it, s) }
        text(str(R.string.updates_note), 13f, color = R.color.muted, top = 16)
    }

    private fun Blocks.notice(n: Notice, s: Shown) = card(if (n.unread) Tone.BLUE else Tone.WHITE, radius = 18, padding = 16, innerGap = 6) {
        val released = n.type == "results_released" && n.exam in setOf("spm", "stpm", "matriculation")
        val exam = when (n.exam) { "spm" -> R.string.updates_exams_spm; "stpm" -> R.string.updates_exams_stpm; else -> R.string.updates_exams_matriculation }
        val title = when {
            n.type == "requirement_changed" -> say(R.string.updates_types_requirement_changed_title, "programme" to (n.programmeId?.let { s.names[it] } ?: str(R.string.updates_a_programme)))
            n.type == "ticket_replied" -> str(R.string.updates_types_ticket_replied_title)
            released -> say(R.string.updates_types_results_released_title, "exam" to str(exam), "year" to n.year.orEmpty())
            else -> n.message
        }
        val body = when {
            n.type == "requirement_changed" -> R.string.updates_types_requirement_changed_body
            n.type == "ticket_replied" -> R.string.updates_types_ticket_replied_body
            released -> R.string.updates_types_results_released_body
            else -> null
        }
        if (n.unread) text("● " + str(R.string.updates_unread).trimEnd(':'), 12f, R.font.outfit_semibold, R.color.link)
        text(title, 16f, R.font.outfit_semibold, top = if (n.unread) 2 else 0)
        body?.let { intro(it, 14f, top = 2) }
        noticeTime(n.createdAt)?.let { text(it, 12f, color = R.color.muted, top = 2) }
        val open: Pair<Int, () -> Unit>? = when {
            n.type == "ticket_replied" -> R.string.updates_open_help to { openOnce(HelpActivity::class.java) }
            n.type == "results_released" -> R.string.updates_open_results to { openOnce(AcademicProfileActivity::class.java) }
            n.programmeId != null && n.programmeId in s.names -> R.string.updates_view to { openProgramme(n.programmeId) }
            else -> null
        }
        open?.let { (label, go) ->
            button(label, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 12) {
                if (n.unread) lifecycleScope.launch { attempt { EngagementApi.markRead(n.id) } }
                go()
            }
        }
        if (n.unread) button(R.string.updates_mark_read, R.drawable.ic_action_check, style = ButtonStyle.PLAIN, radius = 12, top = 4) {
            lifecycleScope.launch { if (attempt { EngagementApi.markRead(n.id) } == null) load(quietly = true) else toast(R.string.updates_mark_failed) }
        }
    }

    /** "17 Dis 2026, 3:20 PTG" in Malaysian time, as the website writes it. */
    private fun noticeTime(timestamp: String?): String? {
        val date = runCatching {
            java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }.parse(timestamp ?: return null)
        }.getOrNull() ?: return null
        val locale = resources.configuration.locales[0]
        return java.text.DateFormat.getDateTimeInstance(java.text.DateFormat.MEDIUM, java.text.DateFormat.SHORT, locale)
            .apply { timeZone = java.util.TimeZone.getTimeZone("Asia/Kuala_Lumpur") }.format(date)
    }
}

/** The bell's count of unread notices in the top bar; hidden at none, or when it cannot be read. */
fun AppCompatActivity.refreshNoticeBadge() {
    val badge = findViewById<TextView>(R.id.notifications_badge) ?: return
    NoticeCount.last?.let { show(badge, it) }
    lifecycleScope.launch {
        val count = try {
            EngagementApi.unreadCount()
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            return@launch
        }
        NoticeCount.last = count
        show(badge, count)
    }
}

private fun show(badge: TextView, count: Int) {
    badge.text = if (count > 9) "9+" else count.toString()
    badge.visibility = if (count > 0) android.view.View.VISIBLE else android.view.View.GONE
}

/** The last count read, so a new screen shows it at once while it reads it again. */
private object NoticeCount {
    @Volatile var last: Int? = null
}

// ---- Profile ----

/** "School results 2026", "Form 4 target grades (2025)", "SPM results 2025", "Diploma 2024"… (web recordLabel). */
fun Context.recordLabel(r: AcademicRecord): String {
    val year = r.examYear?.toString() ?: getString(R.string.academic_history_no_year)
    val kind = when {
        r.qualification == "school" -> "school"
        r.qualification == "spm" && r.kind == "target" -> "target"
        r.qualification == "spm" -> "actual"
        else -> r.qualification
    }
    if (r.formLevel != null && kind == "school") return getString(R.string.academic_history_with_form_school).fill("form" to r.formLevel, "year" to year).trim()
    if (r.formLevel != null && kind == "target") return getString(R.string.academic_history_with_form_target).fill("form" to r.formLevel, "year" to year).trim()
    val label = when (kind) {
        "school" -> R.string.academic_history_labels_school
        "target" -> R.string.academic_history_labels_target
        "actual" -> R.string.academic_history_labels_actual
        "stpm" -> R.string.academic_history_labels_stpm
        "matriculation" -> R.string.academic_history_labels_matriculation
        "foundation" -> R.string.academic_history_labels_foundation
        "a_level" -> R.string.academic_history_labels_a_level
        "diploma" -> R.string.academic_history_labels_diploma
        "dvm" -> R.string.academic_history_labels_dvm
        "dkm" -> R.string.academic_history_labels_dkm
        "certificate" -> R.string.academic_history_labels_certificate
        "svm" -> R.string.academic_history_labels_svm
        else -> R.string.academic_history_labels_skm
    }
    return getString(label).fill("year" to year).trim()
}

/** Figma: M / Profil & perjalanan saya, laid out as the website's "Profil saya": account, level, results, merit. */
class ProfileActivity : BlockActivity(activeTab = null, gap = 14) {
    private class Shown(val me: Me, val records: List<AcademicRecord>, val subjects: List<Subject>, val merit: MeritInputs?)

    private var state: Load<Shown> = Load.Loading

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onRestart() {
        super.onRestart()
        load(quietly = state is Load.Ready)
    }

    private fun load(quietly: Boolean = false) = loadInto({
        val subjects = optional { CatalogueApi.subjects() }
        val merit = optional { loadMeritInputs(this@ProfileActivity) }
        val records = async { ProfileApi.records() }
        Shown(ProfileApi.me(), records.await(), subjects.await().orEmpty(), merit.await())
    }, quietly) { state = it; rebuild() }

    override fun Blocks.build() {
        eyebrow(R.string.profile_eyebrow)
        title(R.string.profile_title)
        intro(R.string.profile_intro)
        if (waiting(state, R.string.academic_loading, R.string.academic_load_error) { load() }) return
        val s = state.ready ?: return
        val me = s.me
        val level = EducationLevel.entries.find { it.apiValue == me.educationLevel }
        val higher = level?.qualifications?.map { it.apiValue }.orEmpty()
        val form = when (me.educationLevel) { "form1_3" -> "school" to "school"; "form4_5" -> "spm" to "target"; null -> null; else -> "spm" to "actual" }
        val record = s.records.find { it.qualification in higher } ?: form?.let { (q, k) -> s.records.find { it.qualification == q && it.kind == k } }
        val others = s.records.filter { it.id != record?.id }.take(5)

        // Only when something is missing: the one step that unlocks the rest.
        when {
            me.educationLevel == null -> missing(R.string.profile_next_level, R.string.profile_next_level_body, R.string.profile_next_level_action) { changeLevel(me) }
            record == null -> missing(R.string.profile_next_results, R.string.profile_next_results_body, R.string.profile_next_results_action) { openOnce(AcademicProfileActivity::class.java) }
        }

        section(R.string.profile_account, R.string.profile_account_hint) {
            val name = AccountService.signedInName ?: AccountService.signedInEmail.orEmpty()
            val avatar = textView(initials(AccountService.signedInName, AccountService.signedInEmail), 16f, R.font.outfit_semibold, R.color.white).apply {
                gravity = Gravity.CENTER
                background = rounded(Tone.NAVY, 999)
            }
            val texts = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
            texts.addView(textView(name, 16f, R.font.outfit_semibold))
            texts.addView(textView(AccountService.signedInEmail.orEmpty(), 13f, color = R.color.muted))
            add(LinearLayout(activity).apply {
                gravity = Gravity.CENTER_VERTICAL
                addView(avatar, LinearLayout.LayoutParams(dp(48), dp(48)))
                addView(texts, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(12) })
            }, 0)
            button(R.string.profile_edit_account, R.drawable.ic_action_pencil, style = ButtonStyle.OUTLINED, radius = 12) { openOnce(PrivacyActivity::class.java) }
        }

        section(R.string.profile_level_title, R.string.profile_level_hint) {
            text(levelPhrase(me), 16f, R.font.outfit_semibold)
            text(str(R.string.profile_change_level_hint), 13f, color = R.color.muted)
            button(R.string.profile_change_level, R.drawable.ic_action_pencil, style = ButtonStyle.OUTLINED, radius = 12) { changeLevel(me) }
        }

        section(R.string.profile_academic_title, R.string.profile_academic_hint) {
            if (record == null) {
                intro(R.string.profile_no_results_body, 14f)
                button(R.string.profile_add_results, R.drawable.ic_action_document, radius = 12) { openOnce(AcademicProfileActivity::class.java) }
                return@section
            }
            inline(textView(activity.recordLabel(record), 15f, R.font.outfit_semibold),
                chip(ChipSpec(str(if (record.confirmed) R.string.academic_status_confirmed else R.string.academic_status_draft),
                    if (record.confirmed) Tone.MINT_CHIP else Tone.CREAM, semibold = true, sizeSp = 12f, padH = 9, padV = 4)), top = 0)
            val boxes = listOfNotNull(
                record.details.cgpa?.let { str(R.string.profile_cgpa) to it.fixed() },
                record.details.muetBand?.let { "MUET" to if (it == 5.5) "5+" else it.fixed(1) },
            )
            if (boxes.isNotEmpty()) row(*boxes.map { (label, value) ->
                LinearLayout(activity).apply {
                    orientation = LinearLayout.VERTICAL
                    background = rounded(Tone.BG, 14)
                    setPadding(dp(14), dp(10), dp(14), dp(10))
                    addView(textView(label, 13f, color = R.color.muted))
                    addView(textView(value, 24f, R.font.outfit_bold))
                }
            }.toTypedArray())
            if (record.subjects.isNotEmpty()) {
                val english = activity.english
                val names = s.subjects.associateBy { it.id }
                pairs(record.subjects.map { (it.customName ?: names[it.subjectId]?.label(english) ?: "—") to it.grade }, 14f, R.font.outfit_regular)
            }
            button(R.string.profile_update_results, R.drawable.ic_action_document, radius = 12) { openOnce(AcademicProfileActivity::class.java) }
        }

        if (me.educationLevel != "form1_3") section(R.string.profile_merit_title, R.string.profile_merit_hint) {
            val merit = s.merit?.merit()
            if (s.merit == null || merit == null) {
                intro(R.string.profile_merit_empty, 14f)
                return@section
            }
            val target = s.merit.basis == MeritBasis.TARGET
            text(str(if (target) R.string.profile_merit_label_target else R.string.profile_merit_label), 13f, color = R.color.muted)
            text(merit.merit.fixed(), 32f, R.font.outfit_bold, top = 0)
            if (target) text(str(R.string.profile_merit_from_target), 13f, color = R.color.muted)
            button(R.string.profile_merit_try_it, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 12) { openOnce(MeritLabActivity::class.java) }
        }

        if (others.isNotEmpty()) section(R.string.academic_history_title, R.string.academic_history_intro) {
            others.forEach { r ->
                text(activity.recordLabel(r), 15f, R.font.outfit_semibold, top = 6)
                text(listOfNotNull(
                    str(if (r.confirmed) R.string.academic_status_confirmed else R.string.academic_status_draft),
                    r.subjects.takeIf { it.isNotEmpty() }?.let { say(R.string.academic_history_subjects, "count" to it.size) },
                    r.details.cgpa?.let { "${str(R.string.profile_cgpa)} ${it.fixed()}" },
                ).joinToString(" · "), 13f, color = R.color.muted, top = 0)
            }
        }

        // The app has no side menu: the student's other pages are reached from here.
        card(radius = 18, padding = 10, innerGap = 0) {
            listOf(
                Triple(R.string.profile_saved, R.drawable.ic_action_bookmark) { openOnce(SavedActivity::class.java) },
                Triple(R.string.updates_title, R.drawable.ic_arrow_right) { openOnce(UpdatesActivity::class.java) },
                Triple(R.string.settings_title, R.drawable.ic_arrow_right) { openOnce(PrivacyActivity::class.java) },
                Triple(R.string.help_title, R.drawable.ic_action_help) { openOnce(HelpActivity::class.java) },
                Triple(R.string.privacy_manage_documents, R.drawable.ic_action_document) { openOnce(DocumentsActivity::class.java) },
            ).forEach { (label, icon, go) ->
                button(label, icon, style = ButtonStyle.PLAIN, radius = 12, top = 0) { go() }.apply { gravity = Gravity.START or Gravity.CENTER_VERTICAL }
            }
        }
        button(R.string.home_sign_out, R.drawable.ic_action_log_out, style = ButtonStyle.OUTLINED, radius = 14) { signOut() }
    }

    private fun Blocks.missing(title: Int, body: Int, action: Int, go: () -> Unit) = card(Tone.CREAM, radius = 18, padding = 16, innerGap = 6) {
        text(str(title), 16f, R.font.outfit_semibold)
        intro(body, 14f)
        button(action, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 12) { go() }
    }

    /** One part of the profile: its name and what it is for, then its content, in a white card. */
    private fun Blocks.section(title: Int, hint: Int, content: Blocks.() -> Unit) = card(radius = 18, padding = 16, innerGap = 8) {
        text(str(title), 17f, R.font.outfit_semibold)
        text(str(hint), 13f, color = R.color.muted, top = 0)
        content()
    }

    private fun levelPhrase(me: Me): String {
        val level = EducationLevel.entries.find { it.apiValue == me.educationLevel } ?: return getString(R.string.profile_level_none)
        val qualification = Qualification.entries.find { it.apiValue == me.higherQualification }
        return when {
            me.formYear != null && level == EducationLevel.FORM1_3 -> getString(R.string.academic_form_n, me.formYear)
            me.formYear != null -> getString(level.title) + " · " + getString(R.string.academic_form_n, me.formYear)
            qualification != null -> getString(level.title) + " · " + getString(qualification.label)
            else -> getString(level.title)
        }
    }

    private fun changeLevel(me: Me) = showLevelChangeSheet(me.toLevelChoice(), null) { load(quietly = true) }

    private fun signOut() = lifecycleScope.launch {
        AccountService.signOut()
        LevelStore.clear(this@ProfileActivity)
        MeritStore.clear(this@ProfileActivity)
        openFresh(MainActivity::class.java)
    }
}

// ---- Settings ----

/** Figma: M / Privasi & tetapan, as the website's "Tetapan": four areas, each saving on its own. */
class PrivacyActivity : BlockActivity(activeTab = null, gap = 12) {
    /** [details] or [prefs] is null when it could not be loaded; its form is then hidden so a save cannot blank real values. */
    private class Shown(val details: Details?, val prefs: NoticePrefs?)

    private var state: Load<Shown> = Load.Loading
    private var section = 0
    private var busy: String? = null
    private val messages = mutableMapOf<String, Pair<Boolean, String>>() // panel → (ok, text)
    private var dateOfBirth: String? = null
    private var consentTicked = false

    private val export = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri -> uri?.let(::writeExport) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    private fun load() = loadInto({
        val prefs = optional { ProfileApi.noticePrefs() }
        val details = runCatching { ProfileApi.details() }.getOrElse { if ((it as? ApiException)?.status == 401) throw it; null }
        Shown(details, prefs.await())
    }) { loaded -> state = loaded; loaded.ready?.let { dateOfBirth = it.details?.dateOfBirth }; rebuild() }

    override fun Blocks.build() {
        title(R.string.settings_title)
        intro(R.string.settings_intro)
        if (waiting(state, R.string.academic_loading) { load() }) return
        val s = state.ready ?: return
        val sections = listOf(R.string.settings_sections_profil_title, R.string.settings_sections_log_masuk_title, R.string.settings_sections_notifikasi_title, R.string.settings_sections_privasi_title)
        chips(sections.mapIndexed { i, t -> ChipSpec(str(t), Tone.WHITE, selected = i == section, sizeSp = 14f, padH = 14, padV = 9, onClick = { section = i; rebuild() }) })
        when (section) {
            0 -> profile(s)
            1 -> security()
            2 -> notices(s)
            else -> privacy(s)
        }
    }

    private fun Blocks.panel(title: Int, hint: Int?, danger: Boolean = false, content: Blocks.() -> Unit) =
        card(radius = 18, padding = 16, innerGap = 8, stroke = if (danger) Tone.RED_SOFT else null) {
            text(str(title), 17f, R.font.outfit_semibold, if (danger) R.color.red_dark else R.color.navy)
            hint?.let { text(str(it), 13f, color = R.color.muted, top = 0) }
            content()
        }

    private fun Blocks.message(key: String) = messages[key]?.let { (ok, text) ->
        text(text, 14f, R.font.outfit_semibold, if (ok) R.color.green else R.color.red_dark)
    }

    /** Shown in place of a form whose saved values could not be loaded. */
    private fun Blocks.unavailable() {
        text(str(R.string.catalogue_error_body), 14f, R.font.outfit_medium, R.color.red_dark)
        button(R.string.catalogue_retry, R.drawable.ic_refresh, style = ButtonStyle.OUTLINED, radius = 12) { state = Load.Loading; rebuild(); load() }
    }

    private fun Blocks.profile(s: Shown) {
        panel(R.string.settings_profile_title, R.string.settings_profile_hint) {
            val details = s.details ?: return@panel unavailable()
            val name = textField(R.string.settings_profile_full_name, AccountService.signedInName.orEmpty(), inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
            name.filters = arrayOf(InputFilter.LengthFilter(120))
            val school = textField(R.string.settings_profile_school, details.schoolName.orEmpty(), hint = str(R.string.settings_profile_school_hint), inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
            school.filters = arrayOf(InputFilter.LengthFilter(160))
            text(str(R.string.settings_profile_date_of_birth), 14f, R.font.outfit_semibold)
            val dob = button(dateOfBirth?.let { iso -> shownDate(iso) } ?: "—", R.drawable.ic_action_pencil, style = ButtonStyle.OUTLINED, radius = 12, top = 4) {}
            dob.setOnClickListener { pickDate { dateOfBirth = it; dob.text = shownDate(it) } }
            text(str(R.string.settings_profile_date_of_birth_hint), 12f, color = R.color.muted, top = 2)
            message("profile")
            button(if (busy == "profile") R.string.activities_saving else R.string.settings_save, R.drawable.ic_action_check, radius = 12) {
                saveProfile(name.text.toString(), school.text.toString())
            }.enableWhen(busy == null)
        }
        panel(R.string.settings_profile_language, R.string.settings_profile_language_hint) {
            val english = activity.english
            val ms = button(R.string.language_ms, style = if (!english) ButtonStyle.PRIMARY else ButtonStyle.OUTLINED, radius = 12) { setLanguage("ms") }
            val en = button(R.string.language_en, style = if (english) ButtonStyle.PRIMARY else ButtonStyle.OUTLINED, radius = 12) { setLanguage("en") }
            row(ms, en)
        }
    }

    private fun Blocks.security() {
        panel(R.string.settings_security_email_title, R.string.settings_security_email_hint) {
            text(str(R.string.settings_security_current_email) + " " + AccountService.signedInEmail.orEmpty(), 14f)
            val email = textField(R.string.settings_security_new_email, "", inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
            message("email")
            button(R.string.settings_security_change_email, R.drawable.ic_action_message, radius = 12) { changeEmail(email.text.toString()) }.enableWhen(busy == null)
        }
        panel(R.string.settings_security_password_title, R.string.settings_security_password_title_hint) {
            val password = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            val current = textField(R.string.settings_security_current_password, "", inputType = password)
            val next = textField(R.string.settings_security_new_password, "", hint = str(R.string.settings_security_password_hint), inputType = password)
            val again = textField(R.string.settings_security_confirm_password, "", inputType = password)
            message("password")
            button(R.string.settings_security_change_password, R.drawable.ic_action_check, radius = 12) {
                changePassword(current.text.toString(), next.text.toString(), again.text.toString())
            }.enableWhen(busy == null)
        }
        panel(R.string.settings_security_devices_title, R.string.settings_security_devices_hint) {
            message("devices")
            button(R.string.settings_security_sign_out_others, R.drawable.ic_action_log_out, style = ButtonStyle.OUTLINED, radius = 12) { signOutOthers() }.enableWhen(busy == null)
        }
    }

    private fun Blocks.notices(s: Shown) = panel(R.string.settings_notifications_title, R.string.settings_notifications_hint) {
        val prefs = s.prefs ?: return@panel unavailable()
        fun toggle(title: Int, hint: Int, on: Boolean, change: (Boolean) -> NoticePrefs) {
            val texts = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
            texts.addView(textView(str(title), 15f, R.font.outfit_semibold))
            texts.addView(textView(str(hint), 13f, color = R.color.muted))
            val switch = MaterialSwitch(activity).apply {
                isChecked = on
                contentDescription = str(title)
                setOnCheckedChangeListener { _, checked -> saveNotices(change(checked)) }
            }
            add(LinearLayout(activity).apply {
                gravity = Gravity.CENTER_VERTICAL
                addView(texts, LinearLayout.LayoutParams(0, -2, 1f))
                addView(switch)
            }, 10)
        }
        toggle(R.string.settings_notifications_requirement_changes, R.string.settings_notifications_requirement_changes_hint, prefs.requirementChanges) { prefs.copy(requirementChanges = it) }
        toggle(R.string.settings_notifications_result_releases, R.string.settings_notifications_result_releases_hint, prefs.resultReleases) { prefs.copy(resultReleases = it) }
        message("notices")
    }

    private fun Blocks.privacy(s: Shown) {
        panel(R.string.settings_privacy_data_title, R.string.settings_privacy_data_hint) {
            message("data")
            button(R.string.settings_privacy_download, R.drawable.ic_action_document, radius = 12) {
                export.launch("edulaunch-data-${java.text.SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(java.util.Date())}.json")
            }.enableWhen(busy == null)
        }
        panel(R.string.settings_privacy_consent_title, R.string.settings_privacy_consent_hint) {
            val details = s.details ?: return@panel unavailable()
            val dob = details.dateOfBirth
            when {
                details.parentConsentAt != null -> text(say(R.string.settings_privacy_consent_given, "date" to (activity.shortDate(details.parentConsentAt) ?: "")), 14f, R.font.outfit_medium, R.color.green)
                dob == null -> intro(R.string.settings_privacy_consent_no_dob, 14f)
                ageOf(dob) >= 18 -> intro(R.string.settings_privacy_consent_not_needed, 14f)
                else -> {
                    val tick = com.google.android.material.checkbox.MaterialCheckBox(activity).apply {
                        text = str(R.string.settings_privacy_consent_statement)
                        isChecked = consentTicked
                        setOnCheckedChangeListener { _, on -> consentTicked = on }
                    }
                    add(tick)
                    message("consent")
                    button(R.string.settings_privacy_consent_confirm, R.drawable.ic_action_check, radius = 12) { giveConsent() }.enableWhen(busy == null)
                }
            }
        }
        panel(R.string.settings_privacy_delete_title, R.string.settings_privacy_delete_hint, danger = true) {
            listOf(R.string.settings_privacy_delete_what_1, R.string.settings_privacy_delete_what_2, R.string.settings_privacy_delete_what_3).forEach { marked("•", str(it), R.color.red_dark, 13f, top = 2) }
            val password = textField(R.string.settings_security_current_password, "", inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
            val word = textField(R.string.settings_privacy_confirm_word_label, "", inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS)
            message("delete")
            button(R.string.settings_privacy_delete_button, R.drawable.ic_action_log_out, radius = 12) { deleteAccount(password.text.toString(), word.text.toString()) }.apply {
                backgroundTintList = android.content.res.ColorStateList.valueOf(getColor(R.color.red_dark))
                enableWhen(busy == null)
            }
        }
    }

    // ---- What each panel does ----

    private fun run(panel: String, block: suspend () -> Pair<Boolean, String>?) {
        busy = panel; messages.remove(panel); rebuild()
        lifecycleScope.launch {
            val result = try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if ((e as? ApiException)?.status == 401) openOnce(SessionExpiredActivity::class.java)
                false to getString(R.string.auth_errors_generic)
            }
            busy = null
            result?.let { messages[panel] = it }
            rebuild()
        }
    }

    private fun saveProfile(name: String, school: String) {
        val trimmed = name.trim()
        if (trimmed.length < 2 || trimmed.length > 120) { messages["profile"] = false to getString(R.string.auth_errors_required); rebuild(); return }
        run("profile") {
            AccountService.updateName(trimmed)?.let { return@run false to getString(messageFor(it)) }
            try {
                ProfileApi.updateDetails(school.trim().ifEmpty { null }, dateOfBirth)
            } catch (e: ApiException) {
                if (e.status == 401) throw e
                return@run false to getString(if (dateOfBirth != null) R.string.auth_errors_invalid_date else R.string.auth_errors_generic)
            }
            true to getString(R.string.settings_saved)
        }
    }

    private fun setLanguage(locale: String) {
        lifecycleScope.launch { AccountService.setLocale(locale) }
        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(locale))
    }

    private fun changeEmail(email: String) {
        val value = email.trim().lowercase()
        when {
            AuthValidation.email(value) != null -> { messages["email"] = false to getString(R.string.error_email); rebuild(); return }
            value == AccountService.signedInEmail?.lowercase() -> { messages["email"] = false to getString(R.string.auth_errors_same_email); rebuild(); return }
        }
        run("email") {
            AccountService.changeEmail(value, if (english) "en" else "ms")?.let { false to getString(messageFor(it)) } ?: (true to getString(R.string.settings_security_email_sent))
        }
    }

    private fun changePassword(current: String, next: String, again: String) {
        val problem = when {
            current.isEmpty() -> R.string.auth_errors_required
            next.length < AuthValidation.MIN_PASSWORD_LENGTH -> -1
            next != again -> R.string.auth_errors_password_mismatch
            else -> null
        }
        if (problem != null) {
            messages["password"] = false to if (problem == -1) getString(R.string.error_password_short, AuthValidation.MIN_PASSWORD_LENGTH) else getString(problem)
            rebuild(); return
        }
        run("password") {
            when (AccountService.checkPassword(current)) {
                null -> Unit
                AuthError.INVALID_CREDENTIALS -> return@run false to getString(R.string.auth_errors_wrong_password)
                else -> return@run false to getString(R.string.auth_errors_generic)
            }
            when (val failed = AccountService.changePassword(next)) {
                null -> true to getString(R.string.settings_security_password_changed)
                AccountService.SAME_PASSWORD -> false to getString(R.string.auth_errors_same_password)
                else -> false to getString(messageFor(AuthError.valueOf(failed)))
            }
        }
    }

    private fun signOutOthers() = run("devices") {
        AccountService.signOutOtherDevices()?.let { false to getString(messageFor(it)) } ?: (true to getString(R.string.settings_security_signed_out_others))
    }

    private fun saveNotices(prefs: NoticePrefs) {
        lifecycleScope.launch {
            val failed = attempt { ProfileApi.setNoticePrefs(prefs) }
            val shown = state.ready
            if (failed == null && shown != null) state = Load.Ready(Shown(shown.details, prefs))
            messages["notices"] = (failed == null) to getString(if (failed == null) R.string.settings_saved else R.string.auth_errors_generic)
            rebuild()
        }
    }

    private fun giveConsent() {
        if (!consentTicked) { messages["consent"] = false to getString(R.string.settings_privacy_consent_required); rebuild(); return }
        run("consent") {
            val details = ProfileApi.giveParentConsent()
            state.ready?.let { state = Load.Ready(Shown(details, it.prefs)) }
            null
        }
    }

    private fun deleteAccount(password: String, word: String) {
        val typed = word.trim().uppercase()
        when {
            password.isEmpty() -> { messages["delete"] = false to getString(R.string.auth_errors_required); rebuild(); return }
            typed != "PADAM" && typed != "DELETE" -> { messages["delete"] = false to getString(R.string.auth_errors_confirm_word); rebuild(); return }
        }
        run("delete") {
            when (AccountService.checkPassword(password)) {
                null -> Unit
                AuthError.INVALID_CREDENTIALS -> return@run false to getString(R.string.auth_errors_wrong_password)
                else -> return@run false to getString(R.string.auth_errors_generic)
            }
            try {
                ProfileApi.deleteAccount()
            } catch (e: ApiException) {
                if (e.status == 401) throw e
                return@run false to getString(R.string.auth_errors_delete_failed)
            }
            // The sign-in account is gone; clear this phone's session too.
            AccountService.signOut()
            LevelStore.clear(this@PrivacyActivity)
            MeritStore.clear(this@PrivacyActivity)
            openFresh(MainActivity::class.java)
            null
        }
    }

    private fun writeExport(uri: Uri) = run("data") {
        val json = exportMyData(AccountService.signedInId, AccountService.signedInEmail, AccountService.signedInName)
        contentResolver.openOutputStream(uri)?.use { it.write(json.toByteArray()) } ?: return@run false to getString(R.string.auth_errors_generic)
        true to getString(R.string.settings_saved)
    }

    private fun pickDate(onPick: (String) -> Unit) {
        val start = Calendar.getInstance().apply {
            dateOfBirth?.split("-")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 3 }?.let { (y, m, d) -> set(y, m - 1, d) } ?: add(Calendar.YEAR, -16)
        }
        DatePickerDialog(this, { _, y, m, d -> onPick(String.format(Locale.ROOT, "%04d-%02d-%02d", y, m + 1, d)) },
            start.get(Calendar.YEAR), start.get(Calendar.MONTH), start.get(Calendar.DAY_OF_MONTH)).apply {
            datePicker.maxDate = System.currentTimeMillis()
        }.show()
    }

    private fun shownDate(iso: String): String = shortDate("${iso}T00:00:00") ?: iso
}

/** Whole years since a date of birth ("YYYY-MM-DD"). */
fun ageOf(dateOfBirth: String, today: Calendar = Calendar.getInstance()): Int {
    val (y, m, d) = dateOfBirth.split("-").mapNotNull { it.toIntOrNull() }.takeIf { it.size == 3 } ?: return 0
    var age = today.get(Calendar.YEAR) - y
    val month = today.get(Calendar.MONTH) + 1
    if (month < m || (month == m && today.get(Calendar.DAY_OF_MONTH) < d)) age -= 1
    return age
}

// ---- Help ----

/** Figma: M / Bantuan & maklumat, as the website's "Bantuan": common questions, ask the team, and the answers. */
class HelpActivity : BlockActivity(activeTab = null, gap = 12) {
    private class Shown(val tickets: List<Ticket>?, val programmes: List<Pair<String, String>>, val names: Map<String, String>)

    private var state: Load<Shown> = Load.Loading
    private val openFaq = mutableSetOf<Int>()
    private var category = 2 // wrong_data, account, other
    private var programme: Int? = null
    private var message = ""
    private var sending = false
    private var result: Pair<Boolean, Int>? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    private fun load(quietly: Boolean = false) = loadInto({
        val english = english
        val tickets = optional { EngagementApi.tickets() }
        val saved = optional { ProfileApi.savedProgrammes().map { it.programmeId } }
        val tr = CatalogueApi.translator(english)
        val ids = (saved.await().orEmpty() + tickets.await().orEmpty().mapNotNull { it.programmeId }).distinct()
        val names = ids.map { id -> optional { id to tr(CatalogueApi.programme(id).first.name) } }.mapNotNull { it.await() }.toMap()
        Shown(tickets.await(), saved.await().orEmpty().mapNotNull { id -> names[id]?.let { id to it } }, names)
    }, quietly) { state = it; rebuild() }

    override fun Blocks.build() {
        eyebrow(R.string.help_eyebrow)
        title(R.string.help_title)
        intro(R.string.help_intro)
        text(str(R.string.help_faq_title), 20f, R.font.outfit_bold, top = 16)
        card(radius = 18, padding = 6, innerGap = 0) {
            faq.forEachIndexed { i, (q, a) ->
                val open = i in openFaq
                val question = textView((if (open) "−  " else "+  ") + str(q), 15f, R.font.outfit_semibold).apply {
                    minHeight = dp(48); gravity = Gravity.CENTER_VERTICAL
                    setPadding(dp(10), dp(8), dp(10), dp(8))
                }
                clickable(question) { if (!openFaq.add(i)) openFaq.remove(i); rebuild() }
                add(question, 0)
                if (open) add(textView(str(a), 14f, color = R.color.muted).apply { setPadding(dp(10), 0, dp(10), dp(10)) }, 0)
            }
        }
        if (waiting(state, R.string.help_loading) { load() }) return
        val s = state.ready ?: return
        askForm(s)
        mine(s)
    }

    private fun Blocks.askForm(s: Shown) = card(radius = 18, padding = 16, innerGap = 8) {
        text(str(R.string.help_ask_title), 19f, R.font.outfit_bold)
        intro(R.string.help_ask_intro, 14f, top = 0)
        val categories = listOf(R.string.help_form_categories_wrong_data, R.string.help_form_categories_account, R.string.help_form_categories_other)
        dropdown(R.string.help_form_category, categories.map(::str), category) { category = it; result = null; rebuild() }
        if (category == 0) {
            dropdown(R.string.help_form_programme, s.programmes.map { it.second }, programme, placeholder = str(R.string.help_form_pick_programme)) { programme = it }
            text(str(R.string.help_form_programme_hint), 12f, color = R.color.muted, top = 2)
        }
        val box = textField(R.string.help_form_message, message, hint = str(if (category == 0) R.string.help_form_placeholder_data else R.string.help_form_placeholder),
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
        box.filters = arrayOf(InputFilter.LengthFilter(2000))
        box.minLines = 3
        box.gravity = Gravity.TOP or Gravity.START
        box.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(e: android.text.Editable?) { message = e?.toString().orEmpty() }
        })
        result?.let { (ok, text) -> text(str(text), 14f, R.font.outfit_semibold, if (ok) R.color.green else R.color.red_dark) }
        button(if (sending) R.string.help_form_sending else R.string.help_form_send, R.drawable.ic_action_message, radius = 12) { send(s) }.enableWhen(!sending)
    }

    private fun Blocks.mine(s: Shown) {
        text(str(R.string.help_mine_title), 20f, R.font.outfit_bold, top = 16)
        val tickets = s.tickets
        when {
            tickets == null -> card(radius = 18, padding = 16) { intro(R.string.help_mine_unavailable, 14f) }
            tickets.isEmpty() -> card(radius = 18, padding = 16) { intro(R.string.help_mine_empty, 14f) }
            else -> tickets.forEach { t ->
                card(radius = 18, padding = 16, innerGap = 6) {
                    val (status, tone) = when (t.status) {
                        "closed" -> R.string.help_status_closed to Tone.MINT_CHIP
                        "in_progress" -> R.string.help_status_in_progress to Tone.CREAM
                        else -> R.string.help_status_open to Tone.BG
                    }
                    val cat = when (t.category) { "wrong_data" -> R.string.help_form_categories_wrong_data; "account" -> R.string.help_form_categories_account; else -> R.string.help_form_categories_other }
                    inline(chip(ChipSpec(str(status), tone, semibold = true, sizeSp = 12f, padH = 9, padV = 4)),
                        textView(listOfNotNull(str(cat), activity.shortDate(t.createdAt)).joinToString(" · "), 12f, color = R.color.muted), top = 0)
                    t.programmeId?.let { s.names[it] }?.let { text(it, 14f, R.font.outfit_semibold) }
                    text(t.message, 14f)
                    t.reply?.let { reply ->
                        card(Tone.BLUE, radius = 12, padding = 12, innerGap = 4) {
                            text(listOfNotNull(str(R.string.help_reply), activity.shortDate(t.closedAt)).joinToString(" · "), 12f, R.font.outfit_semibold, R.color.link)
                            text(reply, 14f)
                        }
                    }
                }
            }
        }
    }

    private fun send(s: Shown) {
        val text = message.trim()
        val programmeId = if (category == 0) programme?.let { s.programmes.getOrNull(it)?.first } else null
        val problem = when {
            text.length < 10 -> R.string.help_form_errors_short
            category == 0 && programmeId == null -> R.string.help_form_errors_programme
            else -> null
        }
        if (problem != null) { result = false to problem; rebuild(); return }
        sending = true; result = null; rebuild()
        lifecycleScope.launch {
            val failed = attempt { EngagementApi.openTicket(listOf("wrong_data", "account", "other")[category], programmeId, text) }
            sending = false
            result = if (failed == null) true to R.string.help_form_sent
            else false to if ((failed as? ApiException)?.code == TOO_MANY_OPEN) R.string.help_form_errors_too_many else R.string.help_form_errors_generic
            if (failed == null) { message = ""; programme = null; load(quietly = true) } else rebuild()
        }
    }

    private val faq = listOf(
        R.string.help_faq_1_q to R.string.help_faq_1_a, R.string.help_faq_2_q to R.string.help_faq_2_a, R.string.help_faq_3_q to R.string.help_faq_3_a,
        R.string.help_faq_4_q to R.string.help_faq_4_a, R.string.help_faq_5_q to R.string.help_faq_5_a, R.string.help_faq_6_q to R.string.help_faq_6_a,
        R.string.help_faq_7_q to R.string.help_faq_7_a,
    )
}
