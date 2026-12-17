package my.utem.ftmk.edulaunch.explore

import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.Toast
import androidx.annotation.StringRes
import androidx.core.content.res.ResourcesCompat
import kotlinx.coroutines.async
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Eligibility
import my.utem.ftmk.edulaunch.data.EligibilityAnswer
import my.utem.ftmk.edulaunch.data.MAX_COMPARED
import my.utem.ftmk.edulaunch.data.Programme
import my.utem.ftmk.edulaunch.data.ProgrammeDetails
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.Recommendation
import my.utem.ftmk.edulaunch.data.RecommendationApi
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.data.StudentMerit
import my.utem.ftmk.edulaunch.data.compareMerit
import my.utem.ftmk.edulaunch.data.differs
import my.utem.ftmk.edulaunch.data.merit
import my.utem.ftmk.edulaunch.data.pickCompared
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Tab
import my.utem.ftmk.edulaunch.merit.loadMeritInputs
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.enableWhen
import my.utem.ftmk.edulaunch.ui.fixed
import my.utem.ftmk.edulaunch.ui.openOnce

/**
 * M11 / Compare: up to three saved programmes side by side, with what differs marked. Only facts the catalogue holds
 * and what the student's own results say; a row nobody has data for is left out.
 */
class CompareActivity : BlockActivity(Tab.EXPLORE, gap = 14) {
    private class Option(val programme: Programme, val details: ProgrammeDetails, val known: Recommendation?, val status: Eligibility?)

    private class Shown(
        /** How many programmes are saved, also the ones no longer in the catalogue. */
        val savedCount: Int,
        val options: List<Option>,
        val reference: Reference?,
        val merit: StudentMerit?,
        val tr: (String) -> String,
    )

    private var state: Load<Shown> = Load.Loading

    /** The programmes chosen on this screen; null for the newest saved ones. */
    private var picked: List<String>? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onRestart() {
        super.onRestart()
        load(quietly = state is Load.Ready)
    }

    private fun load(quietly: Boolean = false) = loadInto({
        val english = english
        val recommended = optional { RecommendationApi.list().items.associateBy { it.programmeId } }
        val reference = optional { CatalogueApi.reference() }
        val merit = optional { loadMeritInputs(this@CompareActivity).merit() }
        val tr = async { CatalogueApi.translator(english) }
        val saved = ProfileApi.savedProgrammes()
        val known = recommended.await().orEmpty()
        val options = saved.map { s ->
            async {
                val (programme, details) = try {
                    CatalogueApi.programme(s.programmeId)
                } catch (e: ApiException) {
                    if (e.status == 404) return@async null else throw e
                }
                val rec = known[s.programmeId]
                val status = rec?.eligibility ?: (optional { RecommendationApi.eligibility(s.programmeId) }.await() as? EligibilityAnswer.Checked)?.status
                Option(programme, details, rec, status)
            }
        }.mapNotNull { it.await() }
        Shown(saved.size, options, reference.await(), merit.await(), tr.await())
    }, quietly) { state = it; rebuild() }

    override fun Blocks.build() {
        eyebrow(R.string.compare_eyebrow)
        title(R.string.compare_title)
        intro(R.string.compare_intro)
        if (waiting(state, R.string.compare_loading, R.string.compare_unavailable) { load() }) return
        val s = state.ready ?: return
        if (s.options.size < 2) {
            prompt(str(R.string.compare_need_two_title), say(R.string.compare_need_two_body, "count" to s.options.size), str(R.string.tools_my_recommendations)) {
                openOnce(RecommendationsActivity::class.java)
            }
            button(R.string.saved_explore, R.drawable.ic_action_compass, style = ButtonStyle.OUTLINED) { openOnce(ExploreActivity::class.java) }
            return
        }
        val ids = pickCompared(picked, s.options.map { it.programme.id })
        val chosen = ids.mapNotNull { id -> s.options.find { it.programme.id == id } }
        if (chosen.size >= 2) table(chosen, s) else note(R.string.compare_pick_two, caution = true)
        picker(ids, s)
    }

    private fun Blocks.table(chosen: List<Option>, s: Shown) {
        fun institution(o: Option) = if (o.programme.institutionId == null) str(R.string.catalogue_stream_provider) else s.reference?.institution(o.programme.institutionId)?.name
        fun yes(on: Boolean) = str(if (on) R.string.compare_yes else R.string.compare_no)
        fun row(@StringRes label: Int, value: (Option) -> String?) = str(label) to chosen.map(value)
        val rows = listOf(
            row(R.string.compare_institution, ::institution),
            row(R.string.detail_level) { str(levelName(it.programme.studyLevel)) },
            row(R.string.detail_duration) { o -> o.programme.durationSemesters?.let { str(R.string.detail_semesters, it, formatYears(it)) } },
            row(R.string.detail_mode) { o -> o.details.studyMode?.let { activity.modeName(it) } },
            row(R.string.detail_info_campuses) { it.details.campuses.joinToString(", ") },
            row(R.string.compare_average_merit) { o -> o.programme.averageMerit?.let { "${it.value.fixed()} (${it.intakeYear})" } },
            row(R.string.compare_your_status) { o -> o.status?.let { str(statusName(it)) } },
            row(R.string.rec_chance_label) { o -> s.merit?.let { compareMerit(it, o.programme.entryRoutes, o.programme.averageMerit) }?.let { str(chanceName(it.chance)) } },
            row(R.string.compare_interest_fit) { o -> o.known?.interest?.let { str(fitName(it.level)) } },
            row(R.string.flag_interview) { yes(it.details.hasInterview) },
            row(R.string.flag_bumiputera) { yes(it.details.bumiputeraOnly) },
            row(R.string.compare_category) { o -> listOfNotNull(str(R.string.flag_stem).takeIf { o.details.isStem }, str(R.string.flag_tvet).takeIf { o.details.isTvet }).joinToString(" · ") },
            row(R.string.detail_careers) { it.details.careers.take(3).joinToString(", ") },
            row(R.string.detail_fees) { it.details.fees },
        ).filter { (_, values) -> values.any { !it.isNullOrEmpty() } }

        card(radius = 18, padding = 0, innerGap = 0) {
            // The programmes' names, each with a way to open it and to take it out.
            columns(Tone.NAVY, chosen.map { o ->
                LinearLayout(activity).apply {
                    orientation = LinearLayout.VERTICAL
                    val name = s.tr(o.programme.name)
                    addView(textView(name, 14f, R.font.outfit_bold, R.color.white).apply {
                        clickable(this) { openProgramme(o.programme.id) }
                        contentDescription = say(R.string.compare_open, "name" to name)
                    })
                    addView(textView("✕ ${str(R.string.compare_remove_short)}", 12f, R.font.outfit_semibold, R.color.yellow).apply {
                        minHeight = dp(44)
                        gravity = Gravity.CENTER_VERTICAL
                        contentDescription = "${str(R.string.compare_remove)}: $name"
                        clickable(this) { picked = chosen.map { it.programme.id } - o.programme.id; rebuild() }
                    })
                }
            })
            rows.forEach { (label, values) ->
                val differs = differs(values)
                val head = text(label, 12f, R.font.outfit_semibold, R.color.muted, top = 0)
                head.setPadding(dp(14), dp(10), dp(14), 0)
                if (differs) { head.setBackgroundColor(activity.getColor(R.color.cream)); head.contentDescription = "$label (${str(R.string.compare_differs)})" }
                columns(if (differs) Tone.CREAM else Tone.WHITE, values.map { v ->
                    textView(v?.ifEmpty { null } ?: "—", 14f, if (differs) R.font.outfit_semibold else R.font.outfit_regular, if (v.isNullOrEmpty()) R.color.muted else R.color.navy)
                }, topPadding = 2)
                add(android.view.View(activity).apply { setBackgroundColor(activity.getColor(R.color.line)) }, 0).layoutParams.height = dp(1)
            }
        }
        if (rows.any { differs(it.second) }) text(str(R.string.compare_legend), 12f, color = R.color.muted, top = 8)
    }

    /** Views in equal columns on a full-width strip. */
    private fun Blocks.columns(tone: Tone, cells: List<android.view.View>, topPadding: Int = 12) {
        val line = LinearLayout(activity).apply {
            setBackgroundColor(activity.getColor(tone.color))
            setPadding(dp(14), dp(topPadding), dp(14), dp(10))
        }
        cells.forEachIndexed { i, cell -> line.addView(cell, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { if (i > 0) marginStart = dp(10) }) }
        add(line, 0)
    }

    /** Pick two or three of the saved programmes. */
    private fun Blocks.picker(ids: List<String>, s: Shown) {
        if (s.options.size <= 2 && ids.size == s.options.size) return
        val ticked = ids.toMutableSet()
        card(radius = 18, padding = 16, innerGap = 6) {
            text(say(R.string.compare_pick, "max" to MAX_COMPARED), 16f, R.font.outfit_semibold)
            lateinit var compare: android.view.View
            s.options.forEach { o ->
                add(CheckBox(activity).apply {
                    val place = activity.programmeMeta(o.programme, s.reference)
                    text = "${s.tr(o.programme.name)}\n$place"
                    textSize = 14f
                    typeface = ResourcesCompat.getFont(activity, R.font.outfit_medium)
                    setTextColor(activity.getColor(R.color.navy))
                    buttonTintList = activity.getColorStateList(R.color.navy)
                    minHeight = dp(52)
                    isChecked = o.programme.id in ticked
                    setOnCheckedChangeListener { box, on ->
                        if (on && ticked.size >= MAX_COMPARED) {
                            box.isChecked = false
                            Toast.makeText(activity, say(R.string.compare_too_many, "max" to MAX_COMPARED), Toast.LENGTH_SHORT).show()
                            return@setOnCheckedChangeListener
                        }
                        if (on) ticked.add(o.programme.id) else ticked.remove(o.programme.id)
                        compare.enableWhen(ticked.size >= 2)
                    }
                })
            }
            compare = button(R.string.compare_update, R.drawable.ic_action_columns) {
                // Columns stay in the saved list's order.
                picked = s.options.map { it.programme.id }.filter { it in ticked }
                activity.findViewById<android.view.View>(R.id.scroll).scrollTo(0, 0)
                rebuild()
            }
            compare.enableWhen(ticked.size >= 2)
        }
    }
}
