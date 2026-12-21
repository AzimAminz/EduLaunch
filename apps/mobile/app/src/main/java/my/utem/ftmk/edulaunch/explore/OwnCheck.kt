package my.utem.ftmk.edulaunch.explore

import android.app.Activity
import android.content.Context
import android.util.Log
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import androidx.annotation.StringRes
import androidx.lifecycle.lifecycleScope
import kotlin.math.abs
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.AverageMerit
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.CheckedGrade
import my.utem.ftmk.edulaunch.data.Eligibility
import my.utem.ftmk.edulaunch.data.EligibilityAnswer
import my.utem.ftmk.edulaunch.data.HIGHER_GRADES
import my.utem.ftmk.edulaunch.data.Level
import my.utem.ftmk.edulaunch.data.MeritBasis
import my.utem.ftmk.edulaunch.data.MeritInputs
import my.utem.ftmk.edulaunch.data.PathwayOption
import my.utem.ftmk.edulaunch.data.Pathways
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.RecommendationApi
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.data.ResultsForm
import my.utem.ftmk.edulaunch.data.RuleGroup
import my.utem.ftmk.edulaunch.data.Standing
import my.utem.ftmk.edulaunch.data.compareMerit
import my.utem.ftmk.edulaunch.data.merit
import my.utem.ftmk.edulaunch.data.withoutSampleMark
import my.utem.ftmk.edulaunch.documents.ResultEntryActivity
import my.utem.ftmk.edulaunch.home.AcademicProfileActivity
import my.utem.ftmk.edulaunch.merit.MeritLabActivity
import my.utem.ftmk.edulaunch.merit.loadMeritInputs
import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import my.utem.ftmk.edulaunch.onboarding.LevelStore
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.enableWhen
import my.utem.ftmk.edulaunch.ui.fixed
import my.utem.ftmk.edulaunch.ui.openOnce

// Where the student stands on one programme: "Bolehkah saya masuk?", other ways in, and their merit against the
// programme's average. Shown on the programme's page and in the "Kelayakan" tool, like the website's /teroka/[id].

/** What is the student's own about a programme. Each part is null when it could not be read; the rest still shows. */
internal class OwnCheck(
    val eligibility: EligibilityAnswer?,
    val pathways: Pathways?,
    val merit: MeritInputs?,
    var saved: Boolean?,
    /** Subject id to its name in the app's language. */
    val subjects: Map<String, String>,
)

internal suspend fun loadOwnCheck(context: Context, programmeId: String): OwnCheck = coroutineScope {
    val english = context.english
    val eligibility = optional { RecommendationApi.eligibility(programmeId) }
    val pathways = optional { RecommendationApi.pathways(programmeId) }
    val merit = optional { loadMeritInputs(context) }
    val saved = optional { ProfileApi.savedProgrammes().any { it.programmeId == programmeId } }
    val subjects = optional { CatalogueApi.subjects().associate { it.id to it.label(english) } }
    OwnCheck(eligibility.await(), pathways.await(), merit.await(), saved.await(), subjects.await().orEmpty())
}

/** Opens the form that holds the results a check is missing. */
internal fun Activity.openResults(spm: Boolean = false) {
    val level = LevelStore.load(this)?.level
    // After pre-university or a certificate the profile is about that qualification; SPM has its own form.
    val spmForm = spm && (level == EducationLevel.AFTER_PREU || level == EducationLevel.AFTER_CERTIFICATE)
    openOnce(if (spmForm) ResultEntryActivity::class.java else AcademicProfileActivity::class.java)
}

// ---- "Bolehkah saya masuk?" ----

@StringRes
private fun checkName(status: Eligibility): Int = when (status) {
    Eligibility.ELIGIBLE -> R.string.elig_status_eligible
    Eligibility.ALMOST -> R.string.elig_status_almost
    Eligibility.NOT_YET -> R.string.elig_status_not_yet
}

/** The outcome for the student's route, then each requirement with what they have: ✓ met, ✗ not met, ? to confirm. */
internal fun Blocks.eligibilityCard(programmeId: String, answer: EligibilityAnswer, subjects: Map<String, String>, tr: (String) -> String) =
    card(radius = 18, padding = 16, innerGap = 10) {
        text(str(R.string.elig_title), 17f, R.font.outfit_semibold)
        when (answer) {
            EligibilityAnswer.NoRequirement -> intro(R.string.elig_no_requirement, 14f)
            is EligibilityAnswer.NoRoute -> intro(say(R.string.elig_no_route, "routes" to answer.routes.joinToString(", ") { activity.routeName(it) }), 14f)
            is EligibilityAnswer.NoResults -> {
                intro(say(if (answer.missingCgpa) R.string.elig_no_cgpa else R.string.elig_no_grades, "route" to activity.routeName(answer.entryRoute)), 14f)
                button(R.string.elig_fill_results, R.drawable.ic_arrow_right, iconAtEnd = true) { activity.openResults(spm = !answer.missingCgpa) }
            }
            is EligibilityAnswer.Checked -> checked(programmeId, answer, subjects, tr)
        }
        text(str(R.string.elig_disclaimer), 12f, color = R.color.muted)
    }

private fun Blocks.checked(programmeId: String, answer: EligibilityAnswer.Checked, subjects: Map<String, String>, tr: (String) -> String) {
    card(answer.status.tone(), radius = 14, padding = 14, paddingV = 12, innerGap = 4) {
        text(str(checkName(answer.status)), 17f, R.font.outfit_semibold)
        val body = when (answer.status) {
            Eligibility.ELIGIBLE -> R.string.elig_status_body_eligible
            Eligibility.ALMOST -> R.string.elig_status_body_almost
            Eligibility.NOT_YET -> R.string.elig_status_body_not_yet
        }
        text(say(body, "route" to activity.routeName(answer.entryRoute)), 14f)
        if (answer.isTargetBased) text(str(R.string.elig_target_note), 13f, R.font.outfit_medium)
    }

    val texts = activity.checkTexts()
    fun sentences(group: RuleGroup) = group.rules.map { explainRule(it, subjects, texts) }
    // Syarat Am and Syarat Khas often both ask for the CGPA or MUET: an identical line is listed once.
    answer.groups.distinctBy { it.passed to sentences(it) }.forEach { group ->
        val unsure = !group.passed && group.rules.any { it.unknown }
        val (mark, color, meaning) = when {
            group.passed -> Triple("✓", R.color.green, R.string.elig_met)
            unsure -> Triple("?", R.color.muted, R.string.elig_to_confirm)
            else -> Triple("✗", R.color.red_dark, R.string.elig_not_met)
        }
        val lines = sentences(group)
        val text = if (lines.size == 1) lines.single() else
            str(R.string.elig_one_of) + lines.zip(group.rules).joinToString("") { (line, rule) -> "\n${if (rule.passed) "✓" else "·"} $line" }
        marked(mark, text, color, 14f)
        // The mark itself is not read out, so the line says what it means.
        (column.getChildAt(column.childCount - 1) as LinearLayout).getChildAt(1).contentDescription = "${str(meaning)}: $text"
    }

    if (answer.status != Eligibility.ELIGIBLE) {
        val improve = answer.improve
        if (improve == null) {
            intro(R.string.elig_improve_none, 14f)
        } else if (improve.isNotEmpty()) {
            card(Tone.MINT_SOFT, radius = 14, padding = 14, paddingV = 12, innerGap = 4) {
                text(str(R.string.elig_improve_title), 15f, R.font.outfit_semibold)
                text(str(if (answer.isTargetBased) R.string.elig_improve_body_target else R.string.elig_improve_body), 13f)
                improve.forEach { marked("•", "${subjects[it.subjectId] ?: str(R.string.elig_other_subject)}: ${it.from} → ${it.to}", R.color.green, 14f) }
            }
        }
        if (answer.grades.isNotEmpty()) whatIf(programmeId, answer.grades, subjects)
    }
    if (answer.toConfirm.isNotEmpty()) {
        card(Tone.CREAM, radius = 14, padding = 14, paddingV = 12, innerGap = 4) {
            text(str(R.string.elig_to_confirm), 15f, R.font.outfit_semibold)
            answer.toConfirm.forEach { marked("•", tr(it).withoutSampleMark(), R.color.navy, 14f) }
            text(str(R.string.elig_to_confirm_note), 12f, color = R.color.muted)
        }
    }
}

/** "Cuba gred lain": folded at first; a change is only checked, never saved. */
private fun Blocks.whatIf(programmeId: String, grades: List<CheckedGrade>, subjects: Map<String, String>) {
    val tried = grades.associate { it.subjectId to it.grade }.toMutableMap()
    var open = false
    var checking = false
    var result: Eligibility? = null
    var failed = false

    live(innerGap = 8) { redraw ->
        if (!open) {
            button(R.string.elig_what_if_title, R.drawable.ic_action_pencil, style = ButtonStyle.OUTLINED) { open = true; redraw() }
            return@live
        }
        text(str(R.string.elig_what_if_title), 15f, R.font.outfit_semibold)
        intro(R.string.elig_what_if_intro, 13f)
        val changed = grades.filter { tried[it.subjectId] != it.grade }
        grades.forEach { g ->
            val scale = if (g.scale == "spm") ResultsForm.ACTUAL.grades else HIGHER_GRADES[g.scale] ?: ResultsForm.SCHOOL.grades.takeIf { g.scale == "school" } ?: listOf(g.grade)
            gradeRow(subjects[g.subjectId] ?: str(R.string.elig_other_subject), tried.getValue(g.subjectId), scale, highlighted = tried[g.subjectId] != g.grade) {
                tried[g.subjectId] = it
                result = null
                failed = false
                redraw()
            }
        }
        button(if (checking) R.string.elig_what_if_checking else R.string.elig_what_if_check) {
            checking = true
            redraw()
            activity.lifecycleScope.launch {
                try {
                    val answer = RecommendationApi.whatIf(programmeId, changed.map { it.copy(grade = tried.getValue(it.subjectId)) })
                    result = (answer as? EligibilityAnswer.Checked)?.status
                    failed = result == null
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    Log.w("WhatIf", "Could not check other grades", e)
                    failed = true
                } finally {
                    checking = false
                }
                redraw()
            }
        }.enableWhen(!checking && changed.isNotEmpty())
        if (changed.isNotEmpty() && !checking) {
            button(R.string.elig_what_if_reset, style = ButtonStyle.PLAIN) {
                grades.forEach { tried[it.subjectId] = it.grade }
                result = null
                failed = false
                redraw()
            }
        }
        result?.let { status ->
            card(status.tone(), radius = 12, padding = 12, paddingV = 10) {
                text(say(R.string.elig_what_if_result, "status" to str(checkName(status))), 14f, R.font.outfit_semibold)
                    .accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
            }
        }
        if (failed) text(str(R.string.elig_what_if_error), 13f, color = R.color.red_dark)
    }
}

/** "Matematik          [ B ▾ ]": a subject and its grade, which opens the scale. [note] goes under the subject. */
internal fun Blocks.gradeRow(subject: String, grade: String, scale: List<String>, highlighted: Boolean = false, note: String? = null, end: View? = null, onPick: (String) -> Unit) {
    val line = LinearLayout(activity).apply { gravity = Gravity.CENTER_VERTICAL }
    val name = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
    name.addView(textView(subject, 15f, R.font.outfit_medium))
    note?.let { name.addView(textView(it, 12f, color = R.color.muted)) }
    line.addView(name, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
    val picker = textView("${grade.ifEmpty { "—" }}  ▾", 15f, R.font.outfit_semibold).apply {
        gravity = Gravity.CENTER
        minWidth = dp(72)
        minHeight = dp(44)
        background = rounded(if (highlighted) Tone.YELLOW else Tone.BG, 10, if (highlighted) Tone.NAVY else Tone.LINE)
        contentDescription = say(R.string.elig_grade_for, "subject" to subject, "grade" to grade.ifEmpty { "—" })
    }
    clickable(picker) { pickFrom(picker, scale) { onPick(scale[it]) } }
    line.addView(picker, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { marginStart = dp(10) })
    end?.let { line.addView(it, LinearLayout.LayoutParams(dp(44), dp(44))) }
    add(line)
}

// ---- Other ways in ----

/** Shown per list; the service sends up to five, best first. */
private const val SHOWN_OPTIONS = 3

/**
 * Other ways into a programme the student cannot enter yet: another route first (a diploma, matriculation, STPM…),
 * or a similar programme. The service checked every option against a published requirement.
 */
internal fun Blocks.pathwaysCard(pathways: Pathways, reference: Reference?, names: (String) -> String) = card(radius = 18, padding = 16, innerGap = 10) {
    text(str(R.string.path_title), 17f, R.font.outfit_semibold)
    intro(R.string.path_intro, 14f)

    fun option(o: PathwayOption) {
        card(Tone.BG, radius = 14, padding = 14, paddingV = 12, innerGap = 6, top = 8, onClick = { activity.openProgramme(o.programmeId) }) {
            text(names(o.name), 15f, R.font.outfit_semibold)
            intro(activity.programmeMeta(reference, o.institutionId, o.studyLevel, null), 13f)
            chips(listOf(statusChip(o.status)))
        }
    }

    val steps = pathways.steps.mapNotNull { step -> stepTexts(step.route)?.let { it to step } }
    if (steps.isEmpty() && pathways.similar.isEmpty()) text(str(R.string.path_none), 14f)
    steps.forEach { (texts, step) ->
        text(str(texts.first), 15f, R.font.outfit_semibold, top = 16)
        text(str(texts.second), 14f, top = 4)
        step.options.take(SHOWN_OPTIONS).forEach(::option)
    }
    if (steps.isNotEmpty()) text(str(R.string.path_step_note), 12f, color = R.color.muted)
    if (pathways.similar.isNotEmpty()) {
        text(str(R.string.path_similar_title), 15f, R.font.outfit_semibold, top = 16)
        text(str(R.string.path_similar_body), 14f, top = 4)
        pathways.similar.take(SHOWN_OPTIONS).forEach(::option)
    }
}

/** A step's heading and explanation; null for a route that is not a step. */
private fun stepTexts(route: String): Pair<Int, Int>? = when (route) {
    "diploma" -> R.string.path_steps_diploma_title to R.string.path_steps_diploma_body
    "matrikulasi" -> R.string.path_steps_matrikulasi_title to R.string.path_steps_matrikulasi_body
    "sijil" -> R.string.path_steps_sijil_title to R.string.path_steps_sijil_body
    "svm", "skm", "dkm" -> R.string.path_steps_skills_title to R.string.path_steps_skills_body
    "stpm" -> R.string.path_steps_stpm_title to R.string.path_steps_stpm_body
    else -> null
}

// ---- Merit against the average ----

/** "Merit anda 87.50 ialah 3.20 mata melebihi purata…". */
internal fun Blocks.standingText(s: Standing): String = say(
    when (s.chance) {
        Level.HIGH -> R.string.standing_bands_above
        Level.MEDIUM -> R.string.standing_bands_near
        Level.LOW -> R.string.standing_bands_below
    },
    "merit" to s.merit.fixed(), "average" to s.average.fixed(), "year" to s.year, "gap" to abs(s.gap).fixed(),
)

/** Left out before Form 4, and when the merit and the average come from different groups of candidates. */
internal fun Blocks.standingCard(inputs: MeritInputs, entryRoutes: List<String>, average: AverageMerit?) {
    if (inputs.level == EducationLevel.FORM1_3.apiValue) return
    val standing = inputs.merit()?.let { compareMerit(it, entryRoutes, average) } ?: return
    val tone = when (standing.chance) { Level.HIGH -> Tone.MINT; Level.MEDIUM -> Tone.CREAM; Level.LOW -> Tone.RED_SOFT }
    card(tone, radius = 18, padding = 16, innerGap = 8) {
        text(str(R.string.standing_title), 17f, R.font.outfit_semibold)
        pairs(listOf(
            str(R.string.standing_yours) to standing.merit.fixed(),
            say(R.string.standing_average, "year" to standing.year) to standing.average.fixed(),
        ), font = R.font.outfit_semibold)
        text(standingText(standing), 14f)
        if (inputs.basis == MeritBasis.TARGET) text(str(R.string.standing_target_note), 13f, R.font.outfit_medium)
        text(str(R.string.standing_note), 12f, color = R.color.muted)
        button(R.string.standing_open_lab, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED) { activity.openOnce(MeritLabActivity::class.java) }
    }
}
