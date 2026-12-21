package my.utem.ftmk.edulaunch.home

import android.app.Activity
import android.os.Bundle
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import androidx.annotation.StringRes
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.isVisible
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import java.util.Calendar
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.auth.AccountService
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Eligibility
import my.utem.ftmk.edulaunch.data.Interests
import my.utem.ftmk.edulaunch.data.Level
import my.utem.ftmk.edulaunch.data.MeritBasis
import my.utem.ftmk.edulaunch.data.MeritInputs
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.Recommendation
import my.utem.ftmk.edulaunch.data.RecommendationApi
import my.utem.ftmk.edulaunch.data.RecommendationList
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.data.compareMerit
import my.utem.ftmk.edulaunch.data.merit
import my.utem.ftmk.edulaunch.data.topMatch
import my.utem.ftmk.edulaunch.discover.QuizActivity
import my.utem.ftmk.edulaunch.documents.ResultEntryActivity
import my.utem.ftmk.edulaunch.explore.ExploreActivity
import my.utem.ftmk.edulaunch.explore.Load
import my.utem.ftmk.edulaunch.explore.RecommendationsActivity
import my.utem.ftmk.edulaunch.explore.chanceName
import my.utem.ftmk.edulaunch.explore.english
import my.utem.ftmk.edulaunch.explore.fitName
import my.utem.ftmk.edulaunch.explore.interestName
import my.utem.ftmk.edulaunch.explore.loadInto
import my.utem.ftmk.edulaunch.explore.matchName
import my.utem.ftmk.edulaunch.explore.matchTone
import my.utem.ftmk.edulaunch.explore.openProgramme
import my.utem.ftmk.edulaunch.explore.optional
import my.utem.ftmk.edulaunch.explore.programmeMeta
import my.utem.ftmk.edulaunch.explore.ready
import my.utem.ftmk.edulaunch.explore.statusChip
import my.utem.ftmk.edulaunch.merit.loadMeritInputs
import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import my.utem.ftmk.edulaunch.onboarding.LevelChoice
import my.utem.ftmk.edulaunch.onboarding.LevelStore
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.openOnce
import my.utem.ftmk.edulaunch.ui.say
import my.utem.ftmk.edulaunch.ui.setUpScreen
import my.utem.ftmk.edulaunch.ui.shortDate

/**
 * Student home. Form 1–3 students see their own dashboard (Figma: M / Dashboard · Tingkatan 1–3), focused on
 * choosing a Form 4 stream; everyone else sees M03 / Student home: the best match and the one step that unlocks the
 * most, worked out like the website's home. The top bar and tabs come from AppChrome.kt.
 */
class HomeActivity : AppCompatActivity() {
    /** What the home is drawn from. Null parts could not be read; what rests on them is left out. */
    private class Shown(
        val list: RecommendationList?,
        val reference: Reference?,
        val merit: MeritInputs?,
        val interests: Interests?,
        val savedCount: Int?,
        val hasSchoolResults: Boolean?,
        /** After pre-university or a certificate without SPM results, which most programmes check too. */
        val spmMissing: Boolean,
    )

    /** The level this screen was drawn for; when it changes (in the academic profile, or on the server), it redraws. */
    private var shownFor: LevelChoice? = null
    private var state: Load<Shown> = Load.Loading

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        shownFor = LevelStore.load(this)
        val level = shownFor
        if (level?.level == EducationLevel.FORM1_3) {
            setUpScreen(R.layout.activity_home_form13)
            setUpChrome(active = Tab.HOME)
            showForm13(level)
        } else {
            setUpScreen(R.layout.activity_home)
            setUpChrome(active = Tab.HOME)
        }
        load()

        lifecycleScope.launch {
            LevelStore.fetch(this@HomeActivity)
            redrawIfLevelChanged()
        }
    }

    override fun onResume() {
        super.onResume()
        redrawIfLevelChanged()
    }

    /** Back from another screen: results, interests or saved programmes may have changed. */
    override fun onRestart() {
        super.onRestart()
        load(quietly = state is Load.Ready)
    }

    private fun redrawIfLevelChanged() {
        if (LevelStore.load(this) != shownFor) recreate()
    }

    private fun load(quietly: Boolean = false) = loadInto({
        val english = english
        val tr = async { CatalogueApi.translator(english) }
        val reference = optional { CatalogueApi.reference() }
        val merit = optional { loadMeritInputs(this@HomeActivity) }
        val interests = optional { ProfileApi.interests() }
        val saved = optional { ProfileApi.savedProgrammes().size }
        val records = optional { ProfileApi.records() }
        val list = RecommendationApi.list()
        val names = tr.await()
        val all = records.await()
        val level = LevelStore.load(this@HomeActivity)?.level
        Shown(
            list.copy(items = list.items.map { it.copy(name = names(it.name)) }), reference.await(), merit.await(), interests.await(), saved.await(),
            hasSchoolResults = all?.any { it.qualification == "school" },
            spmMissing = (level == EducationLevel.AFTER_PREU || level == EducationLevel.AFTER_CERTIFICATE) &&
                all != null && all.none { it.qualification == "spm" && it.kind == "actual" },
        )
    }, quietly) { state = it; show() }

    private fun show() {
        if (shownFor?.level == EducationLevel.FORM1_3) showSchool() else showMatches()
    }

    // ---- Everyone after Form 3 ----

    private fun showMatches() {
        val box = findViewById<LinearLayout>(R.id.top_box)
        box.removeAllViews()
        Blocks(this, box, 10).apply {
            val s = state.ready
            val top = s?.list?.items?.topMatch()
            when {
                state is Load.Failed -> {
                    val offline = (state as Load.Failed).offline
                    head(str(if (offline) R.string.catalogue_offline_title else R.string.rec_unavailable))
                    button(R.string.catalogue_retry, style = ButtonStyle.YELLOW) { load() }
                }
                s == null -> head(str(R.string.home_top_title), str(R.string.rec_refreshing))
                top != null -> topMatch(top, s)
                s.list?.items.isNullOrEmpty() -> {
                    val none = s.merit?.basis == MeritBasis.NONE
                    head(str(R.string.home_top_title), str(if (none) R.string.home_top_no_results else R.string.home_top_empty))
                    go(if (none) R.string.home_top_fill_results else R.string.home_top_explore, if (none) AcademicProfileActivity::class.java else ExploreActivity::class.java)
                }
                else -> notYet(s)
            }
        }
        showNextStep()
    }

    private fun Blocks.head(title: String, body: String? = null) {
        text(title, 19f, R.font.outfit_bold, R.color.white)
        body?.let { text(it, 14f, color = R.color.white) }
    }

    private fun Blocks.go(@StringRes text: Int, screen: Class<out Activity>) = go(str(text), screen)
    private fun Blocks.go(text: String, screen: Class<out Activity>) =
        button(text, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.YELLOW) { openOnce(screen) }

    /** The best match and what it rests on, then the way to the whole list. */
    private fun Blocks.topMatch(top: Recommendation, s: Shown) {
        val basis = when (s.merit?.basis) {
            MeritBasis.TARGET -> str(R.string.home_basis_target)
            MeritBasis.ACTUAL -> str(R.string.home_basis_actual)
            else -> null
        }
        text(listOfNotNull(str(R.string.home_top_title), basis).joinToString(" · "), 13f, R.font.outfit_semibold, R.color.yellow)
        card(radius = 14, padding = 14, paddingV = 12, innerGap = 6, onClick = { openProgramme(top.programmeId) }) {
            text((if (top.isTopMatch) "★ " else "") + top.name, 17f, R.font.outfit_bold)
            intro(activity.programmeMeta(s.reference, top.institutionId, top.studyLevel, top.durationSemesters), 13f, top = 2)
            val chance = s.merit?.merit()?.let { compareMerit(it, top.entryRoutes, top.averageMerit) }?.chance
            chips(listOfNotNull(
                statusChip(top.eligibility),
                ChipSpec(str(matchName(top.match)), matchTone(top.match), semibold = true, sizeSp = 12f, padH = 9, padV = 5),
                chance?.let { ChipSpec("${str(R.string.rec_chance_label)}: ${str(chanceName(it))}", Tone.BLUE, semibold = true, sizeSp = 12f, padH = 9, padV = 5) },
            ))
            // Why it is suggested, in a few lines, from what the list worked out.
            marked("✓", if (top.eligibility == Eligibility.ELIGIBLE) str(R.string.home_top_reason_eligible) else say(R.string.home_top_reason_almost, "count" to top.unmet.size), R.color.green)
            top.interest?.sharedTypes?.takeIf { it.isNotEmpty() }?.let { types ->
                marked("✓", say(R.string.home_top_reason_interest, "types" to types.joinToString(" & ") { activity.interestName(it) }), R.color.green)
            }
            top.continuity?.takeIf { it.fieldMatch == "same" || it.fieldMatch == "related" }?.name?.let {
                marked("✓", say(R.string.home_top_reason_continuity, "name" to it), R.color.green)
            }
        }
        go(say(R.string.home_top_all, "count" to s.list?.items?.size), RecommendationsActivity::class.java)
        activity.shortDate(s.list?.generatedAt)?.let { text(say(R.string.home_top_updated, "date" to it), 12f, color = R.color.white, top = 6) }
    }

    /** Programmes in the list, but none to enter yet: what to do about it, and the closest ones. */
    private fun Blocks.notYet(s: Shown) {
        head(str(R.string.home_top_title_not_yet), str(if (s.spmMissing) R.string.home_top_not_yet_spm else R.string.home_top_not_yet_body))
        if (s.spmMissing) go(R.string.home_top_fill_spm, ResultEntryActivity::class.java) else go(R.string.home_top_see_why, RecommendationsActivity::class.java)
        text(str(R.string.home_top_closest), 13f, R.font.outfit_semibold, R.color.yellow)
        s.list?.items.orEmpty().take(3).forEach { r ->
            infoCard(r.name, activity.programmeMeta(s.reference, r.institutionId, r.studyLevel, null), radius = 14, titleSize = 15f, bodySize = 13f, innerGap = 4, top = 8) { openProgramme(r.programmeId) }
        }
    }

    private fun showNextStep() {
        val s = state.ready
        val card = findViewById<View>(R.id.next_card)
        val items = s?.list?.items.orEmpty()
        val step = s?.let {
            nextStep(
                level = shownFor?.level,
                hasResults = s.merit == null || s.merit.basis != MeritBasis.NONE,
                spmMissing = s.spmMissing,
                interestDone = s.interests?.done ?: true,
                savedCount = s.savedCount ?: 1,
                recommendationCount = items.size,
            )
        }
        // The SPM step is already the headline when no programme can be reached without it.
        card.isVisible = step != null && !(step == NextStep.SPM && items.isNotEmpty() && items.topMatch() == null)
        step ?: return
        val started = step == NextStep.INTEREST && (s.interests?.answered ?: 0) > 0
        val (title, action, screen) = when (step) {
            NextStep.LEVEL -> Triple(R.string.home_step_level_title, R.string.home_step_level_action, AcademicProfileActivity::class.java)
            NextStep.RESULTS -> Triple(R.string.home_step_results_title, R.string.home_step_results_action, AcademicProfileActivity::class.java)
            NextStep.SPM -> Triple(R.string.home_step_spm_title, R.string.home_step_spm_action, ResultEntryActivity::class.java)
            NextStep.INTEREST -> Triple(R.string.home_next_title, if (started) R.string.home_step_interest_continue else R.string.home_next_start, QuizActivity::class.java)
            NextStep.SAVE -> Triple(R.string.home_step_save_title, R.string.home_step_save_action, RecommendationsActivity::class.java)
        }
        findViewById<TextView>(R.id.next_title).setText(title)
        findViewById<MaterialButton>(R.id.next_button).apply {
            setText(action)
            setOnClickListener { openOnce(screen) }
        }
    }

    // ---- Form 1–3 ----

    private fun showForm13(level: LevelChoice) {
        val year = Calendar.getInstance().get(Calendar.YEAR)
        findViewById<TextView>(R.id.eyebrow).text = getString(R.string.dash13_eyebrow, level.formYear ?: 3, year)
        findViewById<TextView>(R.id.greeting).text = greeting()
        findViewById<View>(R.id.button_all_streams).setOnClickListener { openOnce(RecommendationsActivity::class.java) }
        findViewById<View>(R.id.button_fill_grades).setOnClickListener { openOnce(AcademicProfileActivity::class.java) }
    }

    /** The Form 4 streams by how well they fit the student's interests, and what is done so far. */
    private fun showSchool() {
        val s = state.ready
        val done = s?.interests?.done
        findViewById<TextView>(R.id.next_body).setText(if (done == false) R.string.home_school_lead_no_interest else R.string.home_school_lead)

        val streams = findViewById<LinearLayout>(R.id.streams)
        streams.removeAllViews()
        val b = Blocks(this, streams, 14)
        when {
            state is Load.Loading -> b.intro(R.string.rec_refreshing, 14f)
            state is Load.Failed -> {
                b.note(if ((state as Load.Failed).offline) R.string.catalogue_offline_title else R.string.rec_unavailable, caution = true)
                b.button(R.string.catalogue_retry, style = ButtonStyle.OUTLINED) { load() }
            }
            done == false -> b.button(
                if ((s.interests?.answered ?: 0) > 0) R.string.home_step_interest_continue else R.string.home_step_interest_action,
                R.drawable.ic_play, style = ButtonStyle.YELLOW,
            ) { openOnce(QuizActivity::class.java) }
            // Labelled by interest fit: the overall score also counts school results, which may not be in yet.
            else -> s?.list?.items.orEmpty().sortedByDescending { it.interest?.fit ?: -1.0 }.take(4).forEachIndexed { i, r ->
                val row = layoutInflater.inflate(R.layout.item_stream, streams, false)
                row.findViewById<TextView>(R.id.name).text = if (i == 0) "★ ${r.name}" else r.name
                row.findViewById<TextView>(R.id.match).apply {
                    isVisible = r.interest != null
                    val fit = r.interest?.level ?: return@apply
                    text = say(R.string.home_school_fit, "level" to getString(fitName(fit)))
                    setBackgroundResource(when (fit) { Level.HIGH -> R.drawable.bg_pill_mint; Level.MEDIUM -> R.drawable.bg_pill_yellow; Level.LOW -> R.drawable.bg_pill_blue })
                }
                b.clickable(row) { openProgramme(r.programmeId) }
                streams.addView(row)
            }
        }
        progress(R.id.progress_interest, done, R.string.home_school_interest_done, R.string.home_school_interest_todo)
        progress(R.id.progress_grades, s?.hasSchoolResults, R.string.home_school_results_done, R.string.home_school_results_todo)
        findViewById<View>(R.id.button_fill_grades).isVisible = s?.hasSchoolResults == false
    }

    /** "✓ done" or "– not yet"; hidden while it is not known. */
    private fun progress(line: Int, done: Boolean?, @StringRes yes: Int, @StringRes no: Int) = findViewById<TextView>(line).run {
        isVisible = done != null
        if (done == null) return@run
        setText(if (done) yes else no)
        setTextColor(getColor(if (done) R.color.navy else R.color.muted))
        setCompoundDrawablesRelativeWithIntrinsicBounds(if (done) R.drawable.ic_tick else R.drawable.ic_dash, 0, 0, 0)
    }

    /** "Selamat pagi, Aiman": by the time of day, with the first name given at sign-up. */
    private fun greeting(): String {
        val name = AccountService.signedInName?.trim()?.split(Regex("\\s+"))?.firstOrNull()
            ?: return getString(R.string.dash13_hello)
        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val text = when {
            hour < 12 -> R.string.dash13_morning
            hour < 19 -> R.string.dash13_afternoon
            else -> R.string.dash13_evening
        }
        return getString(text, name)
    }
}
