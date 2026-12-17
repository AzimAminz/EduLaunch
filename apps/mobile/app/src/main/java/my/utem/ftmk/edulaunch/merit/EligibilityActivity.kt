package my.utem.ftmk.edulaunch.merit

import android.os.Bundle
import android.view.View
import android.view.inputmethod.EditorInfo
import androidx.activity.OnBackPressedCallback
import androidx.core.widget.doAfterTextChanged
import kotlinx.coroutines.async
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Programme
import my.utem.ftmk.edulaunch.data.ProgrammeFilter
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.Recommendation
import my.utem.ftmk.edulaunch.data.RecommendationApi
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.explore.Load
import my.utem.ftmk.edulaunch.explore.OwnCheck
import my.utem.ftmk.edulaunch.explore.eligibilityCard
import my.utem.ftmk.edulaunch.explore.english
import my.utem.ftmk.edulaunch.explore.loadInto
import my.utem.ftmk.edulaunch.explore.loadOwnCheck
import my.utem.ftmk.edulaunch.explore.openProgramme
import my.utem.ftmk.edulaunch.explore.optional
import my.utem.ftmk.edulaunch.explore.pathwaysCard
import my.utem.ftmk.edulaunch.explore.programmeMeta
import my.utem.ftmk.edulaunch.explore.ready
import my.utem.ftmk.edulaunch.explore.saveButton
import my.utem.ftmk.edulaunch.explore.standingCard
import my.utem.ftmk.edulaunch.explore.statusChip
import my.utem.ftmk.edulaunch.explore.waiting
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Tab
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.Tone

/** Programmes listed under each heading of the picker. */
private const val LISTED = 5

/**
 * M14 / Eligibility breakdown, as a tool of its own: pick a programme (saved, recommended or searched by name), then
 * see the same check its page shows.
 */
class EligibilityActivity : BlockActivity(Tab.MERIT_LAB) {
    /** What the picker offers before the student searches. Parts that cannot be read are left out. */
    private class Choices(val reference: Reference, val tr: (String) -> String, val saved: List<Programme>, val list: List<Recommendation>)

    private class Checked(val programme: Programme, val own: OwnCheck)

    private var choices: Load<Choices> = Load.Loading
    private var query = ""
    private var found: Load<List<Programme>>? = null
    private var chosenId: String? = null
    private var checked: Load<Checked> = Load.Loading

    /** Back from a check returns to the picker first. */
    private val backToPicker = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() = choose(null)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        onBackPressedDispatcher.addCallback(this, backToPicker)
        loadChoices()
    }

    /** Back from entering results: what can be checked may have changed. */
    override fun onRestart() {
        super.onRestart()
        loadChoices(quietly = choices is Load.Ready)
        chosenId?.let { check(it, quietly = checked is Load.Ready) }
    }

    private fun loadChoices(quietly: Boolean = false) = loadInto({
        val english = english
        val reference = async { CatalogueApi.reference() }
        val tr = async { CatalogueApi.translator(english) }
        val list = optional { RecommendationApi.list().items }
        val saved = optional {
            ProfileApi.savedProgrammes().take(LISTED).map { s -> optional { CatalogueApi.programme(s.programmeId).first } }.mapNotNull { it.await() }
        }
        Choices(reference.await(), tr.await(), saved.await().orEmpty(), list.await().orEmpty())
    }, quietly) { choices = it; if (chosenId == null) rebuild() }

    private fun search() {
        val text = query.trim()
        if (text.isEmpty()) { found = null; rebuild(); return }
        loadInto({ CatalogueApi.programmes(ProgrammeFilter(query = text)).items }) { if (text == query.trim()) { found = it; rebuild() } }
    }

    private fun choose(id: String?) {
        chosenId = id
        backToPicker.isEnabled = id != null
        findViewById<View>(R.id.scroll).scrollTo(0, 0)
        if (id == null) rebuild() else check(id)
    }

    private fun check(id: String, quietly: Boolean = false) = loadInto({
        val own = async { loadOwnCheck(this@EligibilityActivity, id) }
        Checked(CatalogueApi.programme(id).first, own.await())
    }, quietly) { if (id == chosenId) { checked = it; rebuild() } }

    override fun Blocks.build() {
        eyebrow(R.string.elig_eyebrow)
        if (chosenId != null) result() else picker()
    }

    private fun Blocks.picker() {
        title(R.string.elig_page_title)
        intro(R.string.elig_page_intro)
        if (waiting(choices) { loadChoices() }) return
        val c = choices.ready ?: return

        textField(R.string.elig_search, query, str(R.string.elig_search_hint)).apply {
            imeOptions = EditorInfo.IME_ACTION_SEARCH
            doAfterTextChanged { query = it?.toString().orEmpty() }
            setOnEditorActionListener { _, action, _ -> (action == EditorInfo.IME_ACTION_SEARCH).also { if (it) search() } }
        }
        button(R.string.elig_search_button, R.drawable.ic_search, top = 10) { search() }
        found?.let { state ->
            if (waiting(state) { search() }) return@let
            val items = state.ready.orEmpty()
            heading(R.string.elig_search_results)
            if (items.isEmpty()) note(R.string.elig_search_none)
            items.forEach { p -> option(c.tr(p.name), activity.programmeMeta(p, c.reference), c.list.find { it.programmeId == p.id }, p.id) }
        }
        if (c.saved.isNotEmpty()) {
            heading(R.string.elig_from_saved)
            c.saved.forEach { p -> option(c.tr(p.name), activity.programmeMeta(p, c.reference), c.list.find { it.programmeId == p.id }, p.id) }
        }
        val others = c.list.filter { r -> c.saved.none { it.id == r.programmeId } }.take(LISTED)
        if (others.isNotEmpty()) {
            heading(R.string.elig_from_list)
            others.forEach { r -> option(c.tr(r.name), activity.programmeMeta(c.reference, r.institutionId, r.studyLevel, r.durationSemesters), r, r.programmeId) }
        }
    }

    private fun Blocks.heading(text: Int) = text(str(text), 17f, R.font.outfit_semibold, top = 24)

    private fun Blocks.option(name: String, meta: String, known: Recommendation?, id: String) =
        card(Tone.WHITE, radius = 16, padding = 16, innerGap = 6, top = 10, onClick = { choose(id) }) {
            text(name, 16f, R.font.outfit_semibold)
            intro(meta, 13f)
            known?.let { chips(listOf(statusChip(it.eligibility))) }
        }

    private fun Blocks.result() {
        if (waiting(checked, R.string.elig_checking, R.string.elig_load_error) { chosenId?.let { check(it) } }) return
        val (programme, own) = checked.ready?.let { it.programme to it.own } ?: return
        val c = choices.ready
        val tr = c?.tr ?: { it }
        title(tr(programme.name), 26f)
        intro(activity.programmeMeta(programme, c?.reference), 14f, top = 6)
        if (own.eligibility != null) eligibilityCard(programme.id, own.eligibility, own.subjects, tr) else note(R.string.elig_load_error, caution = true)
        own.pathways?.let { pathwaysCard(it, c?.reference, tr) }
        own.merit?.let { standingCard(it, programme.entryRoutes, programme.averageMerit) }
        own.saved?.let { saved -> saveButton(programme.id, saved) { own.saved = it } }
        button(R.string.elig_open_programme, R.drawable.ic_arrow_right, iconAtEnd = true, top = 10) { openProgramme(programme.id) }
        button(R.string.elig_other, style = ButtonStyle.PLAIN, top = 4) { choose(null) }
    }
}
