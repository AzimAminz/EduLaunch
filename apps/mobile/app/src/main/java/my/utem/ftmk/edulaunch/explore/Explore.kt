package my.utem.ftmk.edulaunch.explore

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.core.net.toUri
import android.os.Bundle
import android.widget.Toast
import androidx.annotation.StringRes
import androidx.core.widget.doAfterTextChanged
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Institution
import my.utem.ftmk.edulaunch.data.Programme
import my.utem.ftmk.edulaunch.data.ProgrammeDetails
import my.utem.ftmk.edulaunch.data.ProgrammeFilter
import my.utem.ftmk.edulaunch.data.ProgrammePage
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.data.Requirement
import my.utem.ftmk.edulaunch.data.withoutSampleMark
import my.utem.ftmk.edulaunch.home.AcademicProfileActivity
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Detail
import my.utem.ftmk.edulaunch.home.FeaturePage
import my.utem.ftmk.edulaunch.home.FeaturePageActivity
import my.utem.ftmk.edulaunch.home.Go
import my.utem.ftmk.edulaunch.home.PageAction
import my.utem.ftmk.edulaunch.home.SavedActivity
import my.utem.ftmk.edulaunch.home.Tab
import my.utem.ftmk.edulaunch.merit.MeritLabActivity
import my.utem.ftmk.edulaunch.roadmap.RoadmapActivity
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.openOnce

// Figma section "4 · Teroka program". Explore, the filter and programme details read the published catalogue
// through the gateway, like the website's /teroka. Recommendations, compare, university and evidence are still the
// design's sample until their own parts are connected.

/**
 * Sample programmes that other sample screens (home's top match, results saved) still point at. Opening one shows
 * the first published programme whose name contains [query].
 */
enum class Program(val query: String) { COMPUTER("Komputer"), ENGINEERING("Kejuruteraan"), DESIGN("Multimedia") }

private const val EXTRA_ID = "programmeId"
private const val EXTRA_QUERY = "query"
private const val EXTRA_INSTITUTION = "institutionId"
private const val EXTRA_FIELD = "fieldId"
private const val EXTRA_LEVEL = "studyLevel"

/** The catalogue's study levels, in the order students meet them. */
private val studyLevels = listOf("form4_stream", "certificate", "skills", "foundation", "matriculation", "stpm", "diploma", "degree")

@StringRes
private fun levelName(level: String): Int = when (level) {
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
private fun Context.routeName(route: String): String = when (route) {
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

private fun Context.modeName(mode: String): String = when (mode) {
    "conventional" -> R.string.mode_conventional
    "work_based" -> R.string.mode_work_based
    "distance" -> R.string.mode_distance
    else -> null
}?.let(::getString) ?: mode

private val Context.english: Boolean get() = resources.configuration.locales[0].language == "en"

fun android.app.Activity.openProgram(program: Program) =
    openOnce(ProgramDetailActivity::class.java) { putExtra(EXTRA_QUERY, program.query) }

fun android.app.Activity.openProgramme(id: String) =
    openOnce(ProgramDetailActivity::class.java) { putExtra(EXTRA_ID, id) }

/** A screen that reads the catalogue: what it shows while loading, after a failure, and once the answer is in. */
private sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Failed(val offline: Boolean, val notFound: Boolean = false) : Load<Nothing>
    data class Ready<T>(val value: T) : Load<T>
}

/** Runs [read] for a screen; failures become [Load.Failed] (no network, a missing programme, or anything else). */
private fun <T> BlockActivity.loadInto(read: suspend CoroutineScope.() -> T, show: (Load<T>) -> Unit) {
    show(Load.Loading)
    lifecycleScope.launch {
        val result = try {
            Load.Ready(coroutineScope { read() })
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Load.Failed(offline = e is IOException, notFound = (e as? ApiException)?.status == 404)
        }
        show(result)
    }
}

/** The loading line, or the failure note with "Cuba lagi"; true when the screen has nothing else to show. */
private fun Blocks.waiting(state: Load<*>, retry: () -> Unit): Boolean = when (state) {
    Load.Loading -> {
        intro(R.string.catalogue_loading)
        true
    }
    is Load.Failed -> {
        card(Tone.CREAM, radius = 16, padding = 16, innerGap = 6) {
            text(str(if (state.offline) R.string.catalogue_offline_title else R.string.catalogue_error_title), 16f, R.font.outfit_semibold)
            intro(if (state.offline) R.string.catalogue_offline_body else R.string.catalogue_error_body, 14f)
        }
        button(R.string.catalogue_retry, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { retry() }
        true
    }
    is Load.Ready -> false
}

/** "Universiti Contoh A · Diploma · 3 tahun": where, what level and how long, for a programme card. */
private fun Blocks.programmeMeta(p: Programme, reference: Reference, withInstitution: Boolean = true): String = listOfNotNull(
    when {
        !withInstitution -> null
        p.institutionId == null -> str(R.string.catalogue_stream_provider)
        else -> reference.institution(p.institutionId)?.name
    },
    str(levelName(p.studyLevel)),
    p.durationSemesters?.let { str(R.string.catalogue_years, formatYears(it)) },
).joinToString("  ·  ")

private fun formatYears(semesters: Int): String = if (semesters % 2 == 0) "${semesters / 2}" else "${semesters / 2}.5"

/** M07 / Explore programs, and M / Hasil program ditapis once a chip or the filter narrows it. */
class ExploreActivity : BlockActivity(Tab.EXPLORE) {
    private class Results(val reference: Reference, val items: List<Programme>, val total: Int, val page: Int, val hasMore: Boolean, val names: (String) -> String)

    private var filter = ProgrammeFilter()
    private var state: Load<Results> = Load.Loading
    private var loadingMore = false

    /** The chips' fields, picked once from the whole list so they stay put while the student filters. */
    private var shortcutIds: List<String>? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        filter = readFilter(intent)
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        filter = readFilter(intent)
        load()
    }

    private fun readFilter(intent: Intent) = ProgrammeFilter(
        query = intent.getStringExtra(EXTRA_QUERY),
        institutionId = intent.getStringExtra(EXTRA_INSTITUTION),
        fieldId = intent.getStringExtra(EXTRA_FIELD),
        studyLevel = intent.getStringExtra(EXTRA_LEVEL),
    )

    private fun load() = loadInto({
        val english = english
        val reference = async { CatalogueApi.reference() }
        val names = async { CatalogueApi.translator(english) }
        val page = CatalogueApi.programmes(filter)
        Results(reference.await(), page.items, page.total, page.page, page.hasMore, names.await())
    }) { state = it; rebuild() }

    private fun loadMore(current: Results) {
        if (loadingMore) return
        loadingMore = true
        lifecycleScope.launch {
            try {
                val next = CatalogueApi.programmes(filter, current.page + 1)
                state = Load.Ready(Results(current.reference, current.items + next.items, next.total, next.page, next.hasMore, current.names))
                rebuild()
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                Toast.makeText(this@ExploreActivity, R.string.catalogue_error_title, Toast.LENGTH_SHORT).show()
            } finally {
                loadingMore = false
            }
        }
    }

    private fun show(newFilter: ProgrammeFilter) {
        filter = newFilter
        load()
    }

    override fun Blocks.build() {
        eyebrow(R.string.explore_eyebrow)
        title(R.string.explore_title)
        val results = (state as? Load.Ready)?.value
        val label = results?.let { filterLabel(it.reference) }
        intro(
            when {
                results == null -> str(R.string.explore_intro)
                label != null -> resources.getQuantityString(R.plurals.explore_results_filtered, results.total, results.total, label)
                else -> resources.getQuantityString(R.plurals.explore_results, results.total, results.total)
            },
        )
        infoCard(label ?: str(R.string.explore_search), null, Tone.WHITE) { openSearch() }

        // "Semua" and the fields students pick most often, like the design's Teknologi / Sains chips.
        results?.let { r ->
            val ids = shortcutIds ?: r.reference.fields.sortedByDescending { f -> r.items.count { f.id in it.fieldIds } }.take(2).map { it.id }
                .also { if (filter.isEmpty) shortcutIds = it }
            val shortcuts = ids.mapNotNull { id -> r.reference.fields.find { it.id == id } }
            val chip = { text: String, fieldId: String? ->
                val on = if (fieldId == null) filter.isEmpty else filter.fieldId == fieldId
                ChipSpec(text, if (on) Tone.YELLOW else Tone.BLUE, sizeSp = 12f, radius = 12, padH = 9, padV = 9) {
                    show(if (fieldId == null) ProgrammeFilter() else ProgrammeFilter(fieldId = fieldId))
                }
            }
            chips(listOf(chip(str(R.string.explore_all), null)) + shortcuts.map { chip(it.label(english), it.id) }, spacing = 16)
        }

        linkBanner(R.drawable.ic_sparkle, str(R.string.explore_matches_title), str(R.string.explore_matches_body)) {
            openOnce(RecommendationsActivity::class.java)
        }

        if (waiting(state) { load() }) return
        val r = results ?: return
        val tones = listOf(Tone.BLUE, Tone.YELLOW, Tone.MINT)
        r.items.forEachIndexed { i, p ->
            infoCard(r.names(p.name), programmeMeta(p, r.reference), tones[i % tones.size]) { openProgramme(p.id) }
        }
        if (r.items.isEmpty()) {
            note(R.string.explore_none)
            button(R.string.search_clear, R.drawable.ic_close, style = ButtonStyle.OUTLINED, radius = 16) { show(ProgrammeFilter()) }
        }
        if (r.hasMore) {
            button(str(R.string.explore_more, r.total - r.items.size), style = ButtonStyle.OUTLINED, radius = 16) { loadMore(r) }
        }

        button(R.string.explore_filter, R.drawable.ic_search, style = ButtonStyle.OUTLINED, radius = 16) { openSearch() }
        button(R.string.explore_university, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 16, top = 12) {
            openOnce(UniversityActivity::class.java)
        }
        button(R.string.explore_saved, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 16, top = 12) {
            openOnce(SavedActivity::class.java)
        }
    }

    /** "Universiti Contoh A • Kejuruteraan • Diploma", or null when nothing is filtered. */
    private fun Blocks.filterLabel(reference: Reference): String? = listOfNotNull(
        filter.query?.trim()?.takeIf { it.isNotEmpty() }?.let { "“$it”" },
        reference.institution(filter.institutionId)?.name,
        reference.fields.find { it.id == filter.fieldId }?.label(english),
        filter.studyLevel?.let { str(levelName(it)) },
    ).joinToString(" • ").takeIf { it.isNotEmpty() }

    private fun openSearch() = openOnce(ProgramSearchActivity::class.java) {
        putExtra(EXTRA_QUERY, filter.query)
        putExtra(EXTRA_INSTITUTION, filter.institutionId)
        putExtra(EXTRA_FIELD, filter.fieldId)
        putExtra(EXTRA_LEVEL, filter.studyLevel)
    }
}

/** M / Cari program mengikut pilihan: name, university, field and level, then the filtered list. Also the top bar's search. */
class ProgramSearchActivity : BlockActivity(Tab.EXPLORE) {
    private var state: Load<Reference> = Load.Loading
    private var query = ""
    private var institutionId: String? = null
    private var fieldId: String? = null
    private var level: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        query = intent.getStringExtra(EXTRA_QUERY).orEmpty()
        institutionId = intent.getStringExtra(EXTRA_INSTITUTION)
        fieldId = intent.getStringExtra(EXTRA_FIELD)
        level = intent.getStringExtra(EXTRA_LEVEL)
        super.onCreate(savedInstanceState)
        load()
    }

    private fun load() = loadInto({ CatalogueApi.reference() }) { state = it; rebuild() }

    override fun Blocks.build() {
        eyebrow(R.string.search_eyebrow)
        title(R.string.search_title)
        intro(R.string.search_intro, 16f)
        illustration(R.drawable.world_campus)
        if (waiting(state) { load() }) return
        val reference = (state as? Load.Ready)?.value ?: return

        textField(R.string.search_name, query, str(R.string.search_name_hint)).doAfterTextChanged { query = it?.toString().orEmpty() }
        val institutions = reference.institutions.sortedBy { it.name }
        combobox(R.string.search_university, institutions.map { it.name }, institutions.indexOfFirst { it.id == institutionId }.takeIf { it >= 0 },
            str(R.string.search_university_placeholder), str(R.string.search_university_hint)) { institutionId = it?.let(institutions::get)?.id }
        val fields = reference.fields.sortedBy { it.label(english) }
        combobox(R.string.search_field, fields.map { it.label(english) }, fields.indexOfFirst { it.id == fieldId }.takeIf { it >= 0 },
            str(R.string.search_field_placeholder), str(R.string.search_field_hint)) { fieldId = it?.let(fields::get)?.id }
        val levelOptions = listOf(str(R.string.search_any_level)) + studyLevels.map { str(levelName(it)) }
        dropdown(R.string.search_level, levelOptions, level?.let { studyLevels.indexOf(it) + 1 }, str(R.string.search_any_level)) { i ->
            level = studyLevels.getOrNull(i - 1)
        }
        button(R.string.search_show, R.drawable.ic_arrow_right, iconAtEnd = true) { showResults() }
        button(R.string.search_clear, R.drawable.ic_close, style = ButtonStyle.OUTLINED) {
            query = ""; institutionId = null; fieldId = null; level = null
            rebuild()
        }
    }

    private fun showResults() = openOnce(ExploreActivity::class.java) {
        putExtra(EXTRA_QUERY, query.trim().takeIf { it.isNotEmpty() })
        putExtra(EXTRA_INSTITUTION, institutionId)
        putExtra(EXTRA_FIELD, fieldId)
        putExtra(EXTRA_LEVEL, level)
    }
}

/** M08 / Program details: the published facts, entry requirements as the official source words them, and its source. */
class ProgramDetailActivity : BlockActivity(Tab.EXPLORE) {
    private class Shown(
        val programme: Programme,
        val details: ProgrammeDetails,
        val requirements: List<Requirement>,
        val reference: Reference,
        val tr: (String) -> String,
    )

    private var state: Load<Shown> = Load.Loading

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        load()
    }

    private fun load() = loadInto({
        val english = english
        val reference = async { CatalogueApi.reference() }
        val tr = async { CatalogueApi.translator(english) }
        // A sample programme from another screen opens the first published one with a matching name.
        val id = intent.getStringExtra(EXTRA_ID)
            ?: CatalogueApi.programmes(ProgrammeFilter(query = intent.getStringExtra(EXTRA_QUERY))).items.firstOrNull()?.id
            ?: throw ApiException(404, "/programmes")
        val (programme, details) = CatalogueApi.programme(id)
        Shown(programme, details, CatalogueApi.requirements(id), reference.await(), tr.await())
    }) { state = it; rebuild() }

    override fun Blocks.build() {
        val failed = state as? Load.Failed
        if (failed?.notFound == true) {
            title(R.string.detail_not_found_title)
            intro(R.string.detail_not_found_body)
            button(R.string.detail_back, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { openOnce(ExploreActivity::class.java) }
            return
        }
        if (waiting(state) { load() }) return
        val s = (state as? Load.Ready)?.value ?: return
        val p = s.programme
        val d = s.details
        val sample = s.requirements.any { it.isSample }

        if (sample) badge(str(R.string.detail_badge))
        val fields = s.reference.fieldsOf(p).map { it.label(english) }
        eyebrow(R.string.explore_eyebrow).apply { text = (fields.firstOrNull() ?: str(levelName(p.studyLevel))).uppercase() }
        val name = s.tr(p.name)
        title(name, 28f)
        if (name != p.name) intro(str(R.string.detail_official_name, p.name), 13f, top = 6)
        val institution = s.reference.institution(p.institutionId)
        if (institution == null) {
            intro(str(R.string.catalogue_stream_provider))
        } else {
            // The institution's name opens its profile.
            intro(institution.name).apply {
                setTextColor(getColor(R.color.link))
                paintFlags = paintFlags or android.graphics.Paint.UNDERLINE_TEXT_FLAG
                clickable(this) { openUniversity(institution.id) }
            }
        }

        val flags = listOf(
            d.isStem to R.string.flag_stem, d.isTvet to R.string.flag_tvet, d.hasInterview to R.string.flag_interview,
            d.bumiputeraOnly to R.string.flag_bumiputera, d.jointDegree to R.string.flag_joint_degree, d.feeder to R.string.flag_feeder,
        ).filter { it.first }.map { ChipSpec(str(it.second), Tone.BLUE, semibold = true, sizeSp = 12f, padH = 9, padV = 5) }
        if (flags.isNotEmpty()) chips(flags)

        // The four facts students compare first.
        card(Tone.BLUE, radius = 18, padding = 16, innerGap = 6) {
            pairs(listOf(
                str(R.string.detail_level) to str(levelName(p.studyLevel)),
                str(R.string.detail_duration) to (p.durationSemesters?.let { str(R.string.detail_semesters, it, formatYears(it)) } ?: "—"),
                str(R.string.detail_mode) to (d.studyMode?.let { modeName(it) } ?: "—"),
                (p.averageMerit?.let { str(R.string.detail_merit_year, it.intakeYear) } ?: str(R.string.detail_merit)) to
                    (p.averageMerit?.let { "%.2f".format(it.value) } ?: "—"),
            ), sizeSp = 14f, top = 0)
        }

        requirements(s)

        val info = listOf(
            R.string.detail_info_code to d.programCode,
            R.string.detail_info_internal_code to d.internalCode,
            R.string.detail_info_faculty to d.faculty,
            R.string.detail_info_nec to d.necCode?.let { code -> s.reference.necName(code)?.let { "$code · $it" } ?: code },
            R.string.detail_info_fields to fields.joinToString(", ").takeIf { it.isNotEmpty() },
            R.string.detail_info_campuses to d.campuses.joinToString(" · ").takeIf { it.isNotEmpty() },
            R.string.detail_info_routes to p.entryRoutes.joinToString(", ") { routeName(it) }.takeIf { it.isNotEmpty() },
        ).mapNotNull { (label, value) -> value?.let { str(label) to it } }
        if (info.isNotEmpty()) {
            card(radius = 18, padding = 16, innerGap = 6) {
                text(str(R.string.detail_info_title), 17f, R.font.outfit_semibold)
                pairs(info, sizeSp = 13f, top = 4)
            }
        }
        if (d.careers.isNotEmpty()) {
            card(radius = 18, padding = 16, innerGap = 6) {
                text(str(R.string.detail_careers), 17f, R.font.outfit_semibold)
                chips(d.careers.map { ChipSpec(it, Tone.BG, sizeSp = 12f, padH = 9, padV = 5) })
            }
        }
        d.fees?.let { infoCard(str(R.string.detail_fees), it, radius = 18, titleSize = 17f) }
        d.note?.let { infoCard(str(R.string.detail_note), it, radius = 18, titleSize = 17f) }
        card(radius = 18, padding = 16, innerGap = 6) {
            text(str(R.string.detail_source_title), 17f, R.font.outfit_semibold)
            intro(if (sample) R.string.detail_source_sample else R.string.detail_source_published, 13f)
            d.sourceUrl?.let { url -> button(R.string.detail_open_source, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED) { openLink(url) } }
        }

        button(R.string.detail_try_merit, radius = 16, wrap = true) { openOnce(MeritLabActivity::class.java) }
        button(R.string.detail_compare, style = ButtonStyle.PLAIN, radius = 16, wrap = true) { openOnce(CompareActivity::class.java) }
    }

    /** Entry requirements per route, each sentence as the official source writes it (in English when translated). */
    private fun Blocks.requirements(s: Shown) = card(radius = 18, padding = 16, innerGap = 8) {
        text(str(R.string.detail_requirements), 17f, R.font.outfit_semibold)
        if (s.requirements.any { it.isSample }) note(R.string.detail_source_sample, caution = true, top = 4)
        if (s.requirements.isEmpty()) intro(R.string.detail_no_requirements, 14f, top = 4)
        val translated = s.requirements.any { r -> r.lines.any { s.tr(it) != it } }
        if (translated) intro(R.string.detail_translated, 12f, top = 4)
        s.requirements.forEach { r ->
            text(routeName(r.entryRoute), 15f, R.font.outfit_semibold, top = 12)
            r.lines.forEach { line -> marked("•", s.tr(line).withoutSampleMark(), R.color.navy, 14f, top = 4) }
        }
    }
}

/** M11 / Compare: the shortlist side by side. */
class CompareActivity : BlockActivity(Tab.EXPLORE) {
    override fun Blocks.build() {
        eyebrow(R.string.compare_eyebrow)
        title(R.string.compare_title)
        intro(R.string.compare_intro)
        for (option in listOf(R.string.compare_a, R.string.compare_b)) {
            card {
                text(str(option), 19f, R.font.outfit_semibold)
                intro(R.string.compare_meta, 14f)
                progress(0.8f)
                pairs(listOf(
                    str(R.string.compare_interest) to str(R.string.compare_high),
                    str(R.string.compare_eligibility) to str(R.string.compare_not_checked),
                ), font = R.font.outfit_regular, color = R.color.muted)
            }
        }
        button(R.string.compare_roadmap, radius = 16, wrap = true) { openOnce(RoadmapActivity::class.java) }
    }
}

private enum class Fit { ELIGIBLE, ALMOST, NOT_YET }

private class Recommendation(
    @StringRes val name: Int,
    @StringRes val institution: Int,
    val fit: Fit,
    val highFit: Boolean,
    val reasons: List<Int>,
    val cautions: List<Int>,
    val chance: Int,
    @StringRes val chanceText: Int,
    val program: Program?,
)

private val recommendations = listOf(
    Recommendation(R.string.program_engineering_full, R.string.rec_eng_institution, Fit.ELIGIBLE, true,
        listOf(R.string.rec_eng_r1, R.string.rec_eng_r2, R.string.rec_eng_r3), listOf(R.string.rec_eng_c1), 3, R.string.rec_eng_chance, Program.ENGINEERING),
    Recommendation(R.string.program_computer_full, R.string.rec_cs_institution, Fit.ELIGIBLE, true,
        listOf(R.string.rec_cs_r1, R.string.rec_cs_r2), emptyList(), 2, R.string.rec_cs_chance, Program.COMPUTER),
    Recommendation(R.string.program_design_full, R.string.rec_design_institution, Fit.ALMOST, false,
        listOf(R.string.rec_design_r1), listOf(R.string.rec_design_c1), 2, R.string.rec_design_chance, Program.DESIGN),
    Recommendation(R.string.rec_med_full, R.string.rec_med_institution, Fit.NOT_YET, false,
        emptyList(), listOf(R.string.rec_med_c1, R.string.rec_med_c2), 1, R.string.rec_med_chance, null),
)

/** M / Cadangan program · padanan AI: eligible first, with reasons, source and offer chance. */
class RecommendationsActivity : BlockActivity(Tab.EXPLORE, gap = 14) {
    private var tab = Fit.ELIGIBLE
    private val saved = mutableSetOf<Int>()

    override fun Blocks.build() {
        eyebrow(R.string.rec_eyebrow, 11f)
        title(R.string.rec_title, 26f, top = 6)
        intro(R.string.rec_intro, 14f, top = 6)
        val small = { text: Int -> ChipSpec(str(text), Tone.WHITE, sizeSp = 12f, padH = 9, padV = 5) }
        chips(listOf(
            small(R.string.rec_profile_level), small(R.string.rec_profile_subjects), small(R.string.rec_profile_interest),
            ChipSpec(str(R.string.rec_profile_check), outlined = true, semibold = true, sizeSp = 12f, padH = 9, padV = 5) {
                openOnce(AcademicProfileActivity::class.java)
            },
        ))
        val tabs = listOf(Fit.ELIGIBLE to str(R.string.rec_tab_eligible, 12), Fit.ALMOST to str(R.string.rec_tab_almost, 5), Fit.NOT_YET to str(R.string.rec_tab_not_yet, 8))
        chips(tabs.map { (fit, text) ->
            ChipSpec(text, Tone.WHITE, selected = fit == tab, semibold = true, padH = 9, padV = 5) { tab = fit; rebuild() }
        })
        recommendations.filter { it.fit == tab }.forEach { programCard(it) }

        card(Tone.BLUE, radius = 16, padding = 16, innerGap = 8) {
            text(str(R.string.rec_how_title), 16f, R.font.outfit_semibold)
            listOf(R.string.rec_how_1, R.string.rec_how_2, R.string.rec_how_3, R.string.rec_how_4).forEach { text(str(it), 13f) }
            text(str(R.string.rec_how_note), 12f, R.font.outfit_medium)
        }
    }

    private fun Blocks.programCard(rec: Recommendation) = card(radius = 16, padding = 16, innerGap = 8) {
        val status = when (rec.fit) {
            Fit.ELIGIBLE -> R.string.rec_status_eligible
            Fit.ALMOST -> R.string.rec_status_almost
            Fit.NOT_YET -> R.string.rec_status_not_yet
        }
        chips(listOf(
            ChipSpec(str(status), if (rec.fit == Fit.ELIGIBLE) Tone.MINT else Tone.CREAM, semibold = true, sizeSp = 12f, padH = 9, padV = 5),
            ChipSpec(str(if (rec.highFit) R.string.rec_fit_high else R.string.rec_fit_medium), Tone.BLUE, sizeSp = 12f, padH = 9, padV = 5),
        ))
        text(str(rec.name), 17f, R.font.outfit_semibold)
        intro(rec.institution, 13f)
        text(str(R.string.rec_why), 12f, R.font.outfit_semibold, R.color.muted)
        rec.reasons.forEach { marked("✓", str(it), R.color.green) }
        rec.cautions.forEach { marked("!", str(it), R.color.muted) }
        text(str(R.string.rec_source), 11f, color = R.color.muted)
        card(Tone.BG, radius = 10, padding = 12, paddingV = 9, innerGap = 3) {
            val level = when (rec.chance) { 3 -> R.string.rec_chance_high; 2 -> R.string.rec_chance_medium; else -> R.string.rec_chance_low }
            inline(
                textView(str(R.string.rec_chance), 12f, R.font.outfit_semibold),
                meter(rec.chance, fill = if (rec.chance == 3) Tone.GREEN else Tone.YELLOW),
                textView(str(level), 12f, R.font.outfit_bold),
            )
            text(str(rec.chanceText), 11f, color = R.color.muted)
        }
        val save = button(str(if (rec.name in saved) R.string.rec_saved else R.string.rec_save), R.drawable.ic_action_bookmark, style = ButtonStyle.OUTLINED) {}
        val requirements = button(R.string.rec_requirements, R.drawable.ic_arrow_right, iconAtEnd = true) { openOnce(EvidenceActivity::class.java) }
        save.setOnClickListener { view ->
            if (!saved.add(rec.name)) saved.remove(rec.name)
            (view as MaterialButton).text = str(if (rec.name in saved) R.string.rec_saved else R.string.rec_save)
        }
        listOf(save, requirements).forEach { it.textSize = 15f; it.iconPadding = dp(6); it.setPadding(dp(4), 0, dp(4), 0) }
        row(save, requirements)
    }
}

/** M / Semak bukti sebelum membuat keputusan (sources behind a programme's requirements). */
val evidencePage = FeaturePage(
    eyebrow = R.string.evidence_eyebrow,
    title = R.string.evidence_title,
    intro = R.string.evidence_intro,
    illustration = R.drawable.world_documents,
    activeTab = Tab.EXPLORE,
    details = listOf(
        Detail(R.string.evidence_status_title, R.string.evidence_status_body),
        Detail(R.string.evidence_when_title, R.string.evidence_when_body),
    ),
    actions = listOf(
        PageAction(R.string.evidence_back, R.drawable.ic_arrow_right, Go.To(ProgramDetailActivity::class.java), iconAtEnd = true),
        PageAction(R.string.evidence_explore, R.drawable.ic_action_compass, Go.To(ExploreActivity::class.java)),
    ),
)

class EvidenceActivity : FeaturePageActivity(evidencePage)

fun android.app.Activity.openUniversity(id: String) =
    openOnce(UniversityActivity::class.java) { putExtra(EXTRA_INSTITUTION, id) }

private fun Context.institutionType(type: String): String = when (type) {
    "public_university" -> R.string.institution_type_public_university
    "private_university" -> R.string.institution_type_private_university
    "polytechnic" -> R.string.institution_type_polytechnic
    "community_college" -> R.string.institution_type_community_college
    "matriculation_college" -> R.string.institution_type_matriculation_college
    "vocational_college" -> R.string.institution_type_vocational_college
    "skills_institute" -> R.string.institution_type_skills_institute
    "private_college" -> R.string.institution_type_private_college
    else -> null
}?.let(::getString) ?: type

/**
 * M / Profil institusi. Without an institution: every university and college in the catalogue. With one: what the
 * catalogue knows about it (type, website) and its published programmes.
 */
class UniversityActivity : BlockActivity(Tab.EXPLORE) {
    private class Shown(val reference: Reference, val programmes: ProgrammePage?, val names: (String) -> String)

    private var state: Load<Shown> = Load.Loading
    private val institutionId: String? get() = intent.getStringExtra(EXTRA_INSTITUTION)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        load()
    }

    private fun load() = loadInto({
        val english = english
        val id = institutionId
        val reference = async { CatalogueApi.reference() }
        val names = async { CatalogueApi.translator(english) }
        val programmes = id?.let { CatalogueApi.programmes(ProgrammeFilter(institutionId = it)) }
        val r = reference.await()
        if (id != null && r.institution(id) == null) throw ApiException(404, "/institutions/$id")
        Shown(r, programmes, names.await())
    }) { state = it; rebuild() }

    override fun Blocks.build() {
        val failed = state as? Load.Failed
        if (failed?.notFound == true) {
            title(R.string.university_not_found)
            button(R.string.university_all, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { openOnce(UniversityActivity::class.java) }
            return
        }
        val s = (state as? Load.Ready)?.value
        val institution = s?.reference?.institution(institutionId)
        if (institution == null) list(s) else profile(institution, s)
    }

    /** Every institution, A to Z. */
    private fun Blocks.list(s: Shown?) {
        eyebrow(R.string.university_eyebrow)
        title(R.string.university_list_title)
        intro(s?.let { resources.getQuantityString(R.plurals.university_count, it.reference.institutions.size, it.reference.institutions.size) }
            ?: str(R.string.university_list_intro))
        if (waiting(state) { load() }) return
        s ?: return
        s.reference.institutions.sortedBy { it.name }.forEach { i ->
            val meta = listOfNotNull(i.type.takeIf { it.isNotEmpty() }?.let { institutionType(it) }, i.shortName).joinToString("  ·  ")
            infoCard(i.name, meta.takeIf { it.isNotEmpty() }, radius = 18, titleSize = 17f) { openUniversity(i.id) }
        }
    }

    private fun Blocks.profile(institution: Institution, s: Shown) {
        eyebrow(R.string.university_eyebrow).apply { if (institution.type.isNotEmpty()) text = institutionType(institution.type).uppercase() }
        title(institution.name, 28f)
        institution.shortName?.let { intro(it) }
        illustration(R.drawable.world_campus)
        val page = s.programmes
        card(Tone.BLUE, radius = 18, padding = 16, innerGap = 6) {
            pairs(listOfNotNull(
                institution.type.takeIf { it.isNotEmpty() }?.let { str(R.string.university_type) to institutionType(it) },
                page?.let { str(R.string.university_programmes) to it.total.toString() },
                institution.websiteUrl?.let { str(R.string.university_website) to it.removePrefix("https://").removePrefix("http://").trimEnd('/') },
            ), sizeSp = 14f, top = 0)
        }
        institution.websiteUrl?.let { url ->
            button(R.string.university_open_website, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 16) { openLink(url) }
        }

        text(str(R.string.university_programmes_title), 19f, R.font.outfit_semibold, top = 24)
        if (page == null || page.items.isEmpty()) {
            note(R.string.university_no_programmes)
        } else {
            val tones = listOf(Tone.BLUE, Tone.YELLOW, Tone.MINT)
            page.items.forEachIndexed { i, p -> infoCard(s.names(p.name), programmeMeta(p, s.reference, withInstitution = false), tones[i % tones.size], radius = 18, titleSize = 17f) { openProgramme(p.id) } }
            if (page.hasMore) {
                button(str(R.string.university_see_all, page.total), R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 16) {
                    openOnce(ExploreActivity::class.java) { putExtra(EXTRA_INSTITUTION, institution.id) }
                }
            }
        }
        button(R.string.university_all, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.PLAIN, radius = 16) {
            openOnce(UniversityActivity::class.java)
        }
    }
}

/** Opens a web link in the phone's browser; says so when there is none. */
private fun android.app.Activity.openLink(url: String) {
    try {
        startActivity(Intent(Intent.ACTION_VIEW, url.toUri()))
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(this, R.string.detail_no_browser, Toast.LENGTH_SHORT).show()
    }
}
