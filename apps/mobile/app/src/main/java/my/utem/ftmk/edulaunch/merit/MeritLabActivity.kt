package my.utem.ftmk.edulaunch.merit

import android.os.Bundle
import android.text.InputType
import android.view.View
import android.widget.ImageView
import android.widget.TextView
import androidx.core.widget.doAfterTextChanged
import kotlin.math.abs
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.LabSubject
import my.utem.ftmk.edulaunch.data.MERIT_SOURCE_CGPA
import my.utem.ftmk.edulaunch.data.MERIT_SOURCE_SPM
import my.utem.ftmk.edulaunch.data.MeritBasis
import my.utem.ftmk.edulaunch.data.MeritInputs
import my.utem.ftmk.edulaunch.data.MeritMode
import my.utem.ftmk.edulaunch.data.ResultsForm
import my.utem.ftmk.edulaunch.data.SPM_UNIVERSAL
import my.utem.ftmk.edulaunch.data.SpmMerit
import my.utem.ftmk.edulaunch.data.SpmResult
import my.utem.ftmk.edulaunch.data.SpmStream
import my.utem.ftmk.edulaunch.data.bestStream
import my.utem.ftmk.edulaunch.data.cgpaMerit
import my.utem.ftmk.edulaunch.data.diplomaMerit
import my.utem.ftmk.edulaunch.data.isSpmUniversal
import my.utem.ftmk.edulaunch.data.spmMerit
import my.utem.ftmk.edulaunch.discover.QuizActivity
import my.utem.ftmk.edulaunch.explore.ExploreActivity
import my.utem.ftmk.edulaunch.explore.Load
import my.utem.ftmk.edulaunch.explore.gradeRow
import my.utem.ftmk.edulaunch.explore.loadInto
import my.utem.ftmk.edulaunch.explore.openLink
import my.utem.ftmk.edulaunch.explore.openResults
import my.utem.ftmk.edulaunch.explore.ready
import my.utem.ftmk.edulaunch.explore.waiting
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Tab
import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.fixed
import my.utem.ftmk.edulaunch.ui.openOnce

/**
 * M09 / Merit Lab: the student's merit worked out live from their results, with the official formula. Grades, the
 * stream and the co-curricular mark can be changed to try "what if"; nothing here is saved to the profile.
 */
class MeritLabActivity : BlockActivity(Tab.MERIT_LAB, gap = 14) {
    /** A subject on the table; [saved] is its grade in the profile, to tell a simulation from the record. */
    private class Row(val subject: LabSubject, var grade: String, val saved: String?)

    private var state: Load<MeritInputs> = Load.Loading
    private var rows = mutableListOf<Row>()
    private var stream = SpmStream.HUMANITIES
    private var cocurricular = ""
    private var cgpa = ""

    /** Draws the result card again; the typed fields stay as they are, so the keyboard does not close. */
    private var redrawResult: () -> Unit = {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    /** Back from the profile: start again only when the saved results changed, so a simulation is not lost. */
    override fun onRestart() {
        super.onRestart()
        val shown = state.ready
        loadInto({ loadMeritInputs(this@MeritLabActivity) }, quietly = shown != null) { next ->
            if (next.ready != shown?.copy(cocurricular = next.ready?.cocurricular ?: 0.0)) start(next)
        }
    }

    private fun load() = loadInto({ loadMeritInputs(this@MeritLabActivity) }) { start(it) }

    private fun start(next: Load<MeritInputs>) {
        state = next
        next.ready?.let(::reset)
        rebuild()
    }

    /** The table as the profile has it: the four universal subjects first, always listed, then the rest. */
    private fun reset(inputs: MeritInputs) {
        fun rank(s: LabSubject) = SPM_UNIVERSAL.indexOf(s.name.uppercase()).let { if (it < 0) SPM_UNIVERSAL.size else it }
        val saved = inputs.subjects.map { (subject, grade) -> Row(subject, grade, grade) }
        val missing = SPM_UNIVERSAL.filter { u -> saved.none { it.subject.name.equals(u, ignoreCase = true) } }
            .mapNotNull { u -> inputs.catalogue.find { it.name.equals(u, ignoreCase = true) } }.map { Row(it, "", null) }
        rows = (saved + missing).sortedBy { rank(it.subject) }.toMutableList()
        stream = bestStream(inputs.subjects.map { (s, grade) -> SpmResult(s.name, grade) })
        cocurricular = inputs.cocurricular.fixed()
        cgpa = inputs.cgpa?.fixed().orEmpty()
    }

    private fun number(text: String, max: Double) = (text.trim().replace(',', '.').toDoubleOrNull() ?: 0.0).coerceIn(0.0, max)
    private fun spm(): SpmMerit = spmMerit(rows.filter { it.grade.isNotEmpty() }.map { SpmResult(it.subject.name, it.grade) }, stream, number(cocurricular, 10.0))

    private fun changed(inputs: MeritInputs) = when (inputs.mode) {
        MeritMode.SPM -> rows.any { it.grade != it.saved.orEmpty() } || inputs.subjects.any { (s, _) -> rows.none { it.subject == s } }
        else -> inputs.cgpa != null && abs(number(cgpa, 4.0) - inputs.cgpa) > 0.001
    }

    override fun Blocks.build() {
        eyebrow(R.string.merit_eyebrow)
        val inputs = state.ready
        if (inputs?.level == EducationLevel.FORM1_3.apiValue) return early()
        // Form 4–5 work from target grades: say so in the title, so the number is never read as a real result.
        val target = inputs != null && (inputs.level == EducationLevel.FORM4_5.apiValue || inputs.basis == MeritBasis.TARGET)
        title(if (target) R.string.merit_title_target else R.string.merit_title)
        intro(if (target) R.string.merit_intro_target else R.string.merit_intro)
        if (waiting(state, R.string.results_loading, R.string.results_load_failed) { load() }) return
        inputs ?: return
        if (inputs.higherQualification == "a_level") note(R.string.merit_a_level, caution = true)

        live { redraw ->
            redrawResult = redraw
            result(inputs)
        }
        if (inputs.mode == MeritMode.SPM) grades(inputs) else cgpa(inputs)
        if (inputs.basis == MeritBasis.NONE) {
            text(str(R.string.merit_add_results), 14f)
            button(R.string.merit_add_results_link, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, top = 6) { openResults() }
        }
        card(Tone.BLUE, radius = 18, padding = 16, innerGap = 8) {
            text(str(R.string.merit_next_title), 17f, R.font.outfit_semibold)
            intro(R.string.merit_next_body, 14f)
            button(R.string.merit_next_action, R.drawable.ic_arrow_right, iconAtEnd = true) { openOnce(ExploreActivity::class.java) }
        }
    }

    /** Form 1–3: no SPM subjects or stream yet, so no merit to show; what helps now. */
    private fun Blocks.early() {
        title(R.string.merit_early_title)
        intro(R.string.merit_early_intro)
        card(radius = 18, padding = 16, innerGap = 8) {
            text(str(R.string.merit_early_now_title), 17f, R.font.outfit_semibold)
            listOf(R.string.merit_early_now_1, R.string.merit_early_now_2, R.string.merit_early_now_3).forEach { marked("•", str(it), R.color.navy, 14f) }
        }
        button(R.string.merit_early_interest, R.drawable.ic_arrow_right, iconAtEnd = true) { openOnce(QuizActivity::class.java) }
        button(R.string.merit_next_action, style = ButtonStyle.OUTLINED, top = 10) { openOnce(ExploreActivity::class.java) }
    }

    /** The merit and how it adds up. */
    private fun Blocks.result(inputs: MeritInputs) = card(Tone.YELLOW, radius = 22, padding = 18, innerGap = 8) {
        val spm = if (inputs.mode == MeritMode.SPM) spm() else null
        val koko = number(cocurricular, 10.0)
        val fromCgpa = cgpaMerit(number(cgpa, 4.0), koko)
        val merit = when (inputs.mode) {
            MeritMode.SPM -> spm!!.merit
            MeritMode.CGPA -> fromCgpa.merit
            MeritMode.DIPLOMA -> diplomaMerit(number(cgpa, 4.0))
        }
        val changed = changed(inputs)
        text(str(if (inputs.basis == MeritBasis.TARGET) R.string.merit_result_title_target else R.string.merit_result_title), 17f, R.font.outfit_semibold)
        text(str(when {
            changed || inputs.basis == MeritBasis.NONE -> R.string.merit_basis_simulation
            inputs.basis == MeritBasis.TARGET -> R.string.merit_basis_target
            else -> R.string.merit_basis_actual
        }), 13f, top = 2)
        text(merit.fixed(), 52f, R.font.outfit_bold, top = 2).accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        text(str(R.string.merit_out_of), 14f, top = 0)
        progress((merit / 100).toFloat(), Tone.NAVY)
        card(Tone.WHITE, radius = 14, padding = 14, paddingV = 10, innerGap = 6) {
            fun line(label: Int, mark: Double, max: Int) = pairs(listOf(str(label) to "${mark.fixed()} / $max"), sizeSp = 14f, top = 4)
            if (spm != null) {
                line(R.string.merit_part_universal, spm.universal.mark, 40)
                line(R.string.merit_part_package, spm.pack.mark, 30)
                line(R.string.merit_part_additional, spm.additional.mark, 10)
                line(R.string.merit_academic, spm.academic, 90)
                line(R.string.merit_cocurricular, spm.cocurricular, 10)
            } else if (inputs.mode == MeritMode.CGPA) {
                line(R.string.merit_academic, fromCgpa.academic, 90)
                line(R.string.merit_cocurricular, fromCgpa.cocurricular, 10)
            } else {
                line(R.string.merit_academic, merit, 100)
            }
        }
        if (spm != null && spm.missing.isNotEmpty()) text(str(R.string.merit_missing_universal), 13f, R.font.outfit_medium)
        if (spm != null && spm.pack.subjects.size < stream.count) text(str(R.string.merit_missing_package), 13f, R.font.outfit_medium)
        if (changed) button(R.string.merit_reset, style = ButtonStyle.OUTLINED) { reset(inputs); rebuild() }
        text(str(when (inputs.mode) {
            MeritMode.SPM -> R.string.merit_formula_spm
            MeritMode.CGPA -> R.string.merit_formula_cgpa
            MeritMode.DIPLOMA -> R.string.merit_formula_diploma
        }), 12f)
        link("${str(R.string.merit_source)} · ${str(R.string.merit_checked)}") { openLink(if (spm != null) MERIT_SOURCE_SPM else MERIT_SOURCE_CGPA) }
        text(str(R.string.merit_disclaimer), 12f)
    }

    private fun Blocks.link(text: String, onClick: () -> Unit): TextView = text(text, 12f, R.font.outfit_semibold, R.color.navy, top = 2).apply {
        paintFlags = paintFlags or android.graphics.Paint.UNDERLINE_TEXT_FLAG
        minHeight = dp(40)
        gravity = android.view.Gravity.CENTER_VERTICAL
        clickable(this, onClick)
    }

    private fun origin(inputs: MeritInputs) = when (inputs.basis) {
        MeritBasis.NONE -> R.string.merit_no_record
        MeritBasis.TARGET -> R.string.merit_from_target
        MeritBasis.ACTUAL -> R.string.merit_from_actual
    }

    private fun Blocks.grades(inputs: MeritInputs) = card(radius = 18, padding = 16, innerGap = 12) {
        text(str(R.string.merit_grades_title), 17f, R.font.outfit_semibold)
        intro(origin(inputs), 13f, top = 4)
        val streams = listOf(R.string.merit_streams_stem_a, R.string.merit_streams_stem_b, R.string.merit_streams_stem_c, R.string.merit_streams_humanities)
        val hints = listOf(R.string.merit_stream_hint_stem_a, R.string.merit_stream_hint_stem_b, R.string.merit_stream_hint_stem_c, R.string.merit_stream_hint_humanities)

        live(innerGap = 12) { redraw ->
            fun changed() { redraw(); redrawResult() }
            dropdown(R.string.merit_stream, streams.map(::str), stream.ordinal) { stream = SpmStream.entries[it]; changed() }
            intro(hints[stream.ordinal], 12f, top = 4)

            val merit = spm()
            rows.forEach { row ->
                val name = row.subject.name
                val part = str(when {
                    isSpmUniversal(name) -> R.string.merit_part_universal
                    merit.pack.subjects.any { it.subject == name } -> R.string.merit_part_package
                    merit.additional.subjects.any { it.subject == name } -> R.string.merit_part_additional
                    else -> R.string.merit_part_not_counted
                })
                val was = row.saved?.takeIf { it != row.grade }?.let { " · " + say(R.string.merit_was_grade, "grade" to it) }.orEmpty()
                val remove = ImageView(activity).takeIf { !isSpmUniversal(name) }?.apply {
                    setImageResource(R.drawable.ic_remove)
                    scaleType = ImageView.ScaleType.CENTER
                    contentDescription = say(R.string.merit_remove, "subject" to row.subject.label)
                    clickable(this) { rows.remove(row); changed() }
                }
                gradeRow(row.subject.label, row.grade, ResultsForm.ACTUAL.grades, highlighted = row.grade != row.saved.orEmpty(), note = part + was, end = remove) { row.grade = it; changed() }
            }
            val free = inputs.catalogue.filter { c -> rows.none { it.subject.name == c.name } }
            if (free.isNotEmpty()) {
                val add = button(R.string.merit_add_subject, R.drawable.ic_chevron_down, iconAtEnd = true, style = ButtonStyle.OUTLINED) {}
                add.setOnClickListener { anchor -> pickFrom(anchor, free.map { it.label }) { rows.add(Row(free[it], "A", null)); changed() } }
            }
        }
        cocurricularField()
    }

    private fun Blocks.cgpa(inputs: MeritInputs) = card(radius = 18, padding = 16, innerGap = 12) {
        text(str(R.string.merit_cgpa_title), 17f, R.font.outfit_semibold)
        intro(if (inputs.basis == MeritBasis.NONE) R.string.merit_cgpa_none else R.string.merit_cgpa_from, 13f, top = 4)
        textField(R.string.merit_cgpa, cgpa, "3.50", DECIMAL).doAfterTextChanged { cgpa = it?.toString().orEmpty(); redrawResult() }
        if (inputs.mode == MeritMode.CGPA) cocurricularField()
    }

    private fun Blocks.cocurricularField() {
        textField(R.string.merit_cocurricular, cocurricular, "10.00", DECIMAL).doAfterTextChanged {
            cocurricular = it?.toString().orEmpty()
            // Remembered on this phone, so programme pages compare with the same mark.
            if (cocurricular.isNotBlank()) MeritStore.save(activity, number(cocurricular, 10.0))
            redrawResult()
        }
        intro(R.string.merit_cocurricular_hint, 12f, top = 4)
    }

    private companion object {
        const val DECIMAL = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
    }
}
