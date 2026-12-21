package my.utem.ftmk.edulaunch.explore

import android.content.Context
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.Toast
import androidx.annotation.StringRes
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Eligibility
import my.utem.ftmk.edulaunch.data.Interests
import my.utem.ftmk.edulaunch.data.Level
import my.utem.ftmk.edulaunch.data.MeritBasis
import my.utem.ftmk.edulaunch.data.MeritInputs
import my.utem.ftmk.edulaunch.data.MeritMode
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.Recommendation
import my.utem.ftmk.edulaunch.data.RecommendationApi
import my.utem.ftmk.edulaunch.data.RecommendationList
import my.utem.ftmk.edulaunch.data.RecommendationSort
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.data.StudentMerit
import my.utem.ftmk.edulaunch.data.compareMerit
import my.utem.ftmk.edulaunch.data.merit
import my.utem.ftmk.edulaunch.data.sortedFor
import my.utem.ftmk.edulaunch.discover.QuizActivity
import my.utem.ftmk.edulaunch.home.AcademicProfileActivity
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Tab
import my.utem.ftmk.edulaunch.merit.loadMeritInputs
import my.utem.ftmk.edulaunch.onboarding.LevelChoice
import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import my.utem.ftmk.edulaunch.onboarding.LevelStore
import my.utem.ftmk.edulaunch.onboarding.Qualification
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.enableWhen
import my.utem.ftmk.edulaunch.ui.fixed
import my.utem.ftmk.edulaunch.ui.openOnce
import my.utem.ftmk.edulaunch.ui.shortDate

// "Cadangan saya" (the website's /cadangan): the recommendation service's list, eligible first, with what each
// suggestion rests on. How a suggestion is worded is shared with the home screen.

/** Cards shown at a time, so a phone screen stays short. */
private const val PAGE = 8
/** Met requirements shown as chips; the rest are summed up in a "+n" chip. */
private const val MET_CHIPS = 4

@StringRes
internal fun matchName(match: Level): Int = when (match) {
    Level.HIGH -> R.string.rec_match_strong
    Level.MEDIUM -> R.string.rec_match_fair
    Level.LOW -> R.string.rec_match_weak
}

internal fun matchTone(match: Level): Tone = when (match) { Level.HIGH -> Tone.MINT; Level.MEDIUM -> Tone.CREAM; Level.LOW -> Tone.BG }

@StringRes
internal fun chanceName(chance: Level): Int = when (chance) {
    Level.HIGH -> R.string.rec_chance_high
    Level.MEDIUM -> R.string.rec_chance_medium
    Level.LOW -> R.string.rec_chance_low
}

@StringRes
internal fun fitName(level: Level): Int = when (level) {
    Level.HIGH -> R.string.rec_levels_high
    Level.MEDIUM -> R.string.rec_levels_medium
    Level.LOW -> R.string.rec_levels_low
}

/** A specialisation in a few words (for the tile) and as it is told in a sentence; null when the app does not know it. */
private fun Context.specialisation(code: String?): Pair<String, String>? = when (code) {
    "cyber_security" -> R.string.rec_specialisation_short_cyber_security to R.string.rec_specialisations_cyber_security
    "data_ai" -> R.string.rec_specialisation_short_data_ai to R.string.rec_specialisations_data_ai
    "software" -> R.string.rec_specialisation_short_software to R.string.rec_specialisations_software
    "networks" -> R.string.rec_specialisation_short_networks to R.string.rec_specialisations_networks
    "creative_media" -> R.string.rec_specialisation_short_creative_media to R.string.rec_specialisations_creative_media
    "information_systems" -> R.string.rec_specialisation_short_information_systems to R.string.rec_specialisations_information_systems
    "accounting_finance" -> R.string.rec_specialisation_short_accounting_finance to R.string.rec_specialisations_accounting_finance
    "management" -> R.string.rec_specialisation_short_management to R.string.rec_specialisations_management
    "hospitality" -> R.string.rec_specialisation_short_hospitality to R.string.rec_specialisations_hospitality
    "health_care" -> R.string.rec_specialisation_short_health_care to R.string.rec_specialisations_health_care
    "education" -> R.string.rec_specialisation_short_education to R.string.rec_specialisations_education
    "law_social" -> R.string.rec_specialisation_short_law_social to R.string.rec_specialisations_law_social
    "engineering_hands_on" -> R.string.rec_specialisation_short_engineering_hands_on to R.string.rec_specialisations_engineering_hands_on
    else -> null
}?.let { (short, long) -> getString(short) to getString(long) }

/** One signal of a suggestion at a glance, and the sentence behind it. */
private class Signal(val label: String, val level: Level?, val value: String, val hint: String?, val sentence: String?)

private fun Blocks.interestSignal(r: Recommendation, reference: Reference): Signal {
    val interest = r.interest ?: return Signal(str(R.string.rec_tiles_interest), null, str(R.string.rec_tiles_no_interest), null, null)
    val field = reference.fields.find { it.id == interest.fieldId }?.label(activity.english)
    val types = interest.sharedTypes.take(2).joinToString(" · ") { activity.interestName(it) }.ifEmpty { null }
    val special = activity.specialisation(interest.specialisation)
    val sentence = when {
        interest.level == Level.LOW && field != null -> say(R.string.rec_interest_weak, "field" to field)
        interest.level == Level.LOW -> str(R.string.rec_interest_weak_no_field)
        types != null && special != null -> say(R.string.rec_interest_match_specialisation, "types" to types, "name" to special.second)
        types != null && field != null -> say(R.string.rec_interest_match, "types" to types, "field" to field)
        types != null -> say(R.string.rec_interest_match_no_field, "types" to types)
        else -> null
    }
    return Signal(str(R.string.rec_tiles_interest), interest.level, str(fitName(interest.level)), special?.first ?: types ?: field, sentence)
}

private fun Blocks.continuitySignal(r: Recommendation): Signal? {
    val c = r.continuity ?: return null
    val name = c.name ?: Qualification.entries.find { it.apiValue == c.qualification }?.let { str(it.label) } ?: c.qualification
    val (level, value, sentence) = when (c.shownMatch) {
        "same" -> Triple(Level.HIGH, R.string.rec_continuity_short_same, R.string.rec_continuity_same)
        "related" -> Triple(Level.MEDIUM, R.string.rec_continuity_short_related, if (c.fieldMatch != null) R.string.rec_continuity_related else R.string.rec_continuity_text)
        else -> Triple(Level.LOW, R.string.rec_continuity_short_none, R.string.rec_continuity_none)
    }
    return Signal(str(R.string.rec_tiles_continuity), level, str(value), name, say(sentence, "name" to name))
}

/** The student's merit against the programme's average, only when both are from the same candidates. */
private fun Blocks.chanceSignal(r: Recommendation, merit: StudentMerit?): Signal {
    val standing = merit?.let { compareMerit(it, r.entryRoutes, r.averageMerit) }
        ?: return Signal(str(R.string.rec_chance_label), null, str(R.string.rec_chance_none), null, str(if (merit == null) R.string.rec_chance_no_merit else R.string.rec_chance_no_data))
    return Signal(
        str(R.string.rec_chance_label), standing.chance, str(chanceName(standing.chance)),
        say(R.string.rec_chance_vs, "merit" to standing.merit.fixed(1), "average" to standing.average.fixed(1)), standingText(standing),
    )
}

class RecommendationsActivity : BlockActivity(Tab.EXPLORE, gap = 14) {
    private class Shown(
        val list: RecommendationList,
        val merit: MeritInputs,
        val reference: Reference,
        val subjects: Map<String, String>,
        /** Null when they could not be read; the list still shows. */
        val interests: Interests?,
        val saved: MutableSet<String>?,
    )

    private var state: Load<Shown> = Load.Loading
    private var refreshing = false
    private var tab: Eligibility? = null
    private var sort = RecommendationSort.MATCH
    private var limit = PAGE
    private var showHow = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    /** Back from a programme, the profile or the quiz: read again, keeping the list in view. */
    override fun onRestart() {
        super.onRestart()
        load(quietly = state is Load.Ready)
    }

    private fun load(quietly: Boolean = false) = loadInto({ read { RecommendationApi.list() } }, quietly) { state = it; rebuild() }

    private suspend fun read(list: suspend () -> RecommendationList): Shown = kotlinx.coroutines.coroutineScope {
        val english = english
        val items = async { list() }
        val merit = async { loadMeritInputs(this@RecommendationsActivity) }
        val reference = async { CatalogueApi.reference() }
        val names = async { CatalogueApi.translator(english) }
        val subjects = async { CatalogueApi.subjects().associate { it.id to it.label(english) } }
        val interests = optional { ProfileApi.interests() }
        val saved = optional { ProfileApi.savedProgrammes().map { it.programmeId }.toMutableSet() }
        val tr = names.await()
        Shown(items.await().let { l -> l.copy(items = l.items.map { it.copy(name = tr(it.name)) }) }, merit.await(), reference.await(), subjects.await(), interests.await(), saved.await())
    }

    private fun refresh() {
        if (refreshing) return
        refreshing = true
        rebuild()
        lifecycleScope.launch {
            try {
                state = Load.Ready(read { RecommendationApi.refresh() })
                limit = PAGE
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                Toast.makeText(this@RecommendationsActivity, R.string.rec_unavailable, Toast.LENGTH_LONG).show()
            } finally {
                refreshing = false
            }
            rebuild()
        }
    }

    override fun Blocks.build() {
        eyebrow(R.string.rec_eyebrow, 11f)
        title(R.string.rec_title, 26f, top = 6)
        intro(R.string.rec_intro, 14f, top = 6)
        if (waiting(state, R.string.rec_refreshing, R.string.rec_unavailable) { load() }) return
        val s = state.ready ?: return
        basedOn(s)

        if (s.interests?.done == false) {
            linkBanner(R.drawable.ic_sparkle, str(R.string.rec_no_interest_title), str(R.string.rec_no_interest_body)) { openOnce(QuizActivity::class.java) }
        }
        when {
            s.list.items.isEmpty() && s.merit.basis == MeritBasis.NONE ->
                prompt(str(R.string.rec_no_results_title), str(R.string.rec_no_results_body), str(R.string.rec_no_results_action)) { openResults() }
            s.list.items.isEmpty() ->
                prompt(str(R.string.rec_empty_title), str(R.string.rec_empty_body), str(R.string.rec_explore)) { openOnce(ExploreActivity::class.java) }
            else -> list(s)
        }
        howItWorks()
    }

    /** What the list was worked out from, with a way to check that data and to work it out again. */
    private fun Blocks.basedOn(s: Shown) {
        val m = s.merit
        val small = { text: String -> ChipSpec(text, Tone.WHITE, sizeSp = 12f, padH = 9, padV = 5) }
        val level = LevelStore.load(activity)?.let { levelText(it) }
        val basis = when {
            m.basis == MeritBasis.NONE -> str(R.string.rec_basis_none)
            m.mode != MeritMode.SPM -> say(R.string.rec_basis_cgpa, "cgpa" to m.cgpa?.fixed())
            else -> say(if (m.basis == MeritBasis.TARGET) R.string.rec_basis_target else R.string.rec_basis_actual, "n" to m.subjects.size)
        }
        val interests = s.interests?.types.orEmpty().take(2).joinToString(" · ") { activity.interestName(it) }
        chips(listOfNotNull(
            level?.let(small), small(basis), m.priorName?.let { small(say(R.string.rec_prior_chip, "name" to it)) },
            s.interests?.let { small(if (it.done) say(R.string.rec_interest_chip, "types" to interests) else str(R.string.rec_no_interest_chip)) },
            activity.shortDate(s.list.generatedAt)?.let { small(say(R.string.rec_updated, "date" to it)) },
            ChipSpec("${str(R.string.rec_check_data)} →", outlined = true, semibold = true, sizeSp = 12f, padH = 9, padV = 5) { openOnce(AcademicProfileActivity::class.java) },
            ChipSpec(str(if (refreshing) R.string.rec_refreshing else R.string.rec_refresh), outlined = true, semibold = true, sizeSp = 12f, padH = 9, padV = 5) { refresh() },
        ))
    }

    private fun levelText(choice: LevelChoice): String = when {
        choice.qualification != null -> getString(choice.qualification.label)
        choice.level == EducationLevel.FORM1_3 || choice.level == EducationLevel.FORM4_5 -> choice.formYear?.let { getString(R.string.academic_form_n, it) } ?: getString(choice.level.title)
        else -> getString(choice.level.title)
    }

    private fun Blocks.list(s: Shown) {
        val shown = tab ?: Eligibility.entries.firstOrNull { s.list.count(it) > 0 } ?: Eligibility.ELIGIBLE
        fun pick(status: Eligibility) { tab = status; limit = PAGE; rebuild() }
        chips(Eligibility.entries.map { status ->
            val name = when (status) {
                Eligibility.ELIGIBLE -> R.string.rec_tabs_eligible
                Eligibility.ALMOST -> R.string.rec_tabs_almost
                Eligibility.NOT_YET -> R.string.rec_tabs_not_yet
            }
            ChipSpec(say(name, "n" to s.list.count(status)), Tone.WHITE, selected = status == shown, semibold = true, padH = 11, padV = 8) { pick(status) }
        })

        val merit = s.merit.merit()
        val items = s.list.items.filter { it.eligibility == shown }.sortedFor(sort, merit)
        if (items.size > 1) {
            val sorts = listOf(R.string.rec_sort_match, R.string.rec_sort_continuity, R.string.rec_sort_interest, R.string.rec_sort_chance, R.string.rec_sort_name)
            dropdown(R.string.rec_sort_label, sorts.map(::str), sort.ordinal) { sort = RecommendationSort.entries[it]; limit = PAGE; rebuild() }
        }
        if (items.isEmpty()) note(R.string.rec_empty_tab)
        items.take(limit).forEach { programmeCard(it, s, merit) }
        if (items.size > limit) button(str(R.string.explore_more, items.size - limit), style = ButtonStyle.OUTLINED) { limit += PAGE; rebuild() }

        // Few programmes to enter yet: the next tab's programme pages show the grades to aim for and other routes in.
        val next = listOf(Eligibility.ALMOST, Eligibility.NOT_YET).firstOrNull { s.list.count(it) > 0 }
        if (s.list.needsAlternatives && next != null) {
            val action = str(if (next == Eligibility.ALMOST) R.string.rec_few_eligible_action_almost else R.string.rec_few_eligible_action_not_yet).takeIf { shown != next }
            prompt(str(R.string.rec_few_eligible_title), str(R.string.rec_few_eligible_body), action) { pick(next) }
        }
    }

    private fun Blocks.programmeCard(r: Recommendation, s: Shown, merit: StudentMerit?) = card(radius = 16, padding = 16, innerGap = 8) {
        chips(listOfNotNull(
            if (r.isTopMatch) ChipSpec("★ ${str(R.string.rec_top_match)}", Tone.YELLOW, semibold = true, sizeSp = 12f, padH = 9, padV = 5) else null,
            statusChip(r.eligibility, if (r.isTargetBased) str(R.string.rec_target_suffix) else ""),
            ChipSpec("${str(matchName(r.match))} · ${r.score}", matchTone(r.match), semibold = true, sizeSp = 12f, padH = 9, padV = 5),
        ))
        text(r.name, 17f, R.font.outfit_semibold)
        intro(activity.programmeMeta(s.reference, r.institutionId, r.studyLevel, r.durationSemesters), 13f, top = 4)

        val signals = listOfNotNull(interestSignal(r, s.reference), continuitySignal(r), chanceSignal(r, merit))
        card(Tone.BG, radius = 12, padding = 12, paddingV = 10, innerGap = 8) { signals.forEach { signal(it) } }

        // Requirements: what is still missing first, then what is met.
        val (unmetTexts, metTexts) = activity.unmetChipTexts() to activity.metChipTexts()
        val unmet = r.unmet.map { group -> group.joinToString(" ${str(R.string.rec_one_of_join).trim()} ") { explainRule(it, s.subjects, unmetTexts) } }
        val met = r.met.map { explainRule(it, s.subjects, metTexts) }.distinct()
        if (unmet.isNotEmpty() || met.isNotEmpty() || r.toConfirm.isNotEmpty()) {
            text(str(R.string.rec_requirements), 12f, R.font.outfit_semibold, R.color.muted)
            chips(buildList {
                unmet.distinct().forEach { add(ChipSpec("✗ $it", Tone.RED_SOFT, sizeSp = 12f, radius = 12, padH = 9, padV = 4, textColor = R.color.red_dark)) }
                met.take(MET_CHIPS).forEach { add(ChipSpec("✓ $it", Tone.MINT_CHIP, sizeSp = 12f, radius = 12, padH = 9, padV = 4, textColor = R.color.green)) }
                if (met.size > MET_CHIPS) add(ChipSpec(say(R.string.rec_more_met, "n" to met.size - MET_CHIPS), Tone.BG, sizeSp = 12f, padH = 9, padV = 4, textColor = R.color.muted))
                if (r.toConfirm.isNotEmpty()) add(ChipSpec("! ${say(R.string.rec_to_confirm_chip, "n" to r.toConfirm.size)}", Tone.CREAM, sizeSp = 12f, padH = 9, padV = 4))
            }, top = 4)
        }

        // The reasons in full sentences, folded so the list stays easy to scan.
        val reasons = signals.mapNotNull { it.sentence }
        if (reasons.isNotEmpty()) {
            var open = false
            live(innerGap = 6) { redraw ->
                val head = text("${str(R.string.rec_why)}  ${if (open) "▴" else "▾"}", 13f, R.font.outfit_semibold, R.color.link)
                head.minHeight = dp(40)
                head.gravity = Gravity.CENTER_VERTICAL
                clickable(head) { open = !open; redraw() }
                if (open) {
                    reasons.forEach { marked("•", it, R.color.muted, 13f) }
                    if (r.toConfirm.isNotEmpty()) marked("•", say(R.string.rec_to_confirm, "n" to r.toConfirm.size), R.color.muted, 13f)
                    text(str(R.string.rec_source), 11f, color = R.color.muted)
                }
            }
        }

        val view = button(R.string.home_top_view, R.drawable.ic_arrow_right, iconAtEnd = true, top = 4) { openProgramme(r.programmeId) }
        s.saved?.let { saved ->
            val save = saveButton(r.programmeId, r.programmeId in saved) { on -> if (on) saved.add(r.programmeId) else saved.remove(r.programmeId) }
            buttonPair(save, view, top = 4)
        }
    }

    /** "Minat      ▮▮▮ Tinggi" with what it rests on underneath. */
    private fun Blocks.signal(s: Signal) {
        val line = LinearLayout(activity).apply { gravity = Gravity.CENTER_VERTICAL }
        line.addView(textView(s.label, 12f, R.font.outfit_semibold, R.color.muted), LinearLayout.LayoutParams(dp(104), LinearLayout.LayoutParams.WRAP_CONTENT))
        val right = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        right.addView(LinearLayout(activity).apply {
            gravity = Gravity.CENTER_VERTICAL
            s.level?.let { level ->
                val (filled, fill) = when (level) { Level.HIGH -> 3 to Tone.GREEN; Level.MEDIUM -> 2 to Tone.YELLOW; Level.LOW -> 1 to Tone.MUTED }
                addView(meter(filled, fill = fill))
            }
            addView(textView(s.value, 13f, R.font.outfit_semibold, if (s.level == null) R.color.muted else R.color.navy).apply { if (s.level != null) setPadding(dp(8), 0, 0, 0) })
        })
        s.hint?.let { right.addView(textView(it, 12f, color = R.color.muted)) }
        line.addView(right, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        add(line)
    }

    private fun Blocks.howItWorks() {
        if (!showHow) {
            button(R.string.rec_how_title, R.drawable.ic_help, style = ButtonStyle.OUTLINED) { showHow = true; rebuild() }
            return
        }
        card(Tone.BLUE, radius = 16, padding = 16, innerGap = 8) {
            text(str(R.string.rec_how_title), 16f, R.font.outfit_semibold)
            fun step(n: Int, @StringRes title: Int, @StringRes caption: Int) {
                text("$n. ${str(title)}", 14f, R.font.outfit_semibold, top = 12)
                text(str(caption), 13f, color = R.color.muted, top = 2)
            }
            step(1, R.string.rec_how_filter_title, R.string.rec_how_filter_caption)
            step(2, R.string.rec_how_weigh_title, R.string.rec_how_weigh_caption)
            pairs(listOf(
                str(R.string.rec_how_weigh_interest) to "40%",
                str(R.string.rec_how_weigh_subjects) to "35%",
                str(R.string.rec_how_weigh_continuity) to "25%",
            ), sizeSp = 13f)
            text(str(R.string.rec_how_weigh_no_prior), 12f, color = R.color.muted)
            step(3, R.string.rec_how_levels_title, R.string.rec_how_levels_caption)
            pairs(listOf(
                str(R.string.rec_match_strong) to str(R.string.rec_how_levels_range_strong),
                str(R.string.rec_match_fair) to str(R.string.rec_how_levels_range_fair),
                str(R.string.rec_match_weak) to str(R.string.rec_how_levels_range_weak),
            ), sizeSp = 13f)
            step(4, R.string.rec_how_chance_title, R.string.rec_how_chance_caption)
            pairs(listOf(
                str(R.string.rec_chance_high) to str(R.string.rec_how_chance_range_high),
                str(R.string.rec_chance_medium) to str(R.string.rec_how_chance_range_medium),
                str(R.string.rec_chance_low) to str(R.string.rec_how_chance_range_low),
            ), sizeSp = 13f)
            listOf(R.string.rec_how_badges_verified, R.string.rec_how_badges_local, R.string.rec_how_badges_guide).forEach { marked("✓", str(it), R.color.green) }
        }
    }
}
