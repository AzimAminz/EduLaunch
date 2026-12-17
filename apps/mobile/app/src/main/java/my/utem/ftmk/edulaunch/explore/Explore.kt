package my.utem.ftmk.edulaunch.explore

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.core.net.toUri
import android.os.Bundle
import android.widget.Toast
import androidx.core.widget.doAfterTextChanged
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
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
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Detail
import my.utem.ftmk.edulaunch.home.FeaturePage
import my.utem.ftmk.edulaunch.home.FeaturePageActivity
import my.utem.ftmk.edulaunch.home.Go
import my.utem.ftmk.edulaunch.home.PageAction
import my.utem.ftmk.edulaunch.home.SavedActivity
import my.utem.ftmk.edulaunch.home.Tab
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.openOnce

// Figma section "4 · Teroka program". Everything here reads the published catalogue through the gateway, like the
// website's /teroka; a programme's page adds the student's own check (OwnCheck.kt).

private const val EXTRA_ID = "programmeId"
private const val EXTRA_QUERY = "query"
private const val EXTRA_INSTITUTION = "institutionId"
private const val EXTRA_FIELD = "fieldId"
private const val EXTRA_LEVEL = "studyLevel"

fun android.app.Activity.openProgramme(id: String) =
    openOnce(ProgramDetailActivity::class.java) { putExtra(EXTRA_ID, id) }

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
            infoCard(r.names(p.name), activity.programmeMeta(p, r.reference), tones[i % tones.size]) { openProgramme(p.id) }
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

    /** The student's own check, read apart so the programme's facts never wait for it. */
    private var own: Load<OwnCheck> = Load.Loading
    private val programmeId: String get() = intent.getStringExtra(EXTRA_ID).orEmpty()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        findViewById<android.view.View>(R.id.scroll).scrollTo(0, 0)
        load()
    }

    /** Back from entering results or Merit Lab: the check may have changed. */
    override fun onRestart() {
        super.onRestart()
        if (state is Load.Ready) loadOwn(quietly = true)
    }

    private fun load() {
        val id = programmeId
        loadInto({
            if (id.isEmpty()) throw ApiException(404, "/programmes")
            val english = english
            val reference = async { CatalogueApi.reference() }
            val tr = async { CatalogueApi.translator(english) }
            val requirements = async { CatalogueApi.requirements(id) }
            val (programme, details) = CatalogueApi.programme(id)
            Shown(programme, details, requirements.await(), reference.await(), tr.await())
        }) { if (id == programmeId) { state = it; rebuild() } }
        loadOwn()
    }

    private fun loadOwn(quietly: Boolean = false) {
        val id = programmeId
        loadInto({ loadOwnCheck(this@ProgramDetailActivity, id) }, quietly) { if (id == programmeId) { own = it; rebuild() } }
    }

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

        own(s)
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

        button(R.string.detail_compare, style = ButtonStyle.PLAIN, radius = 16, wrap = true) { openOnce(CompareActivity::class.java) }
    }

    /** Save, the eligibility check, other ways in, and the student's merit against the programme's average. */
    private fun Blocks.own(s: Shown) {
        val o = own.ready
        if (o == null) {
            card(radius = 18, padding = 16) { intro(R.string.elig_checking, 14f) }
            return
        }
        o.saved?.let { saved -> saveButton(s.programme.id, saved) { o.saved = it } }
        if (o.eligibility != null) eligibilityCard(s.programme.id, o.eligibility, o.subjects, s.tr) else note(R.string.personal_unavailable, caution = true)
        o.pathways?.let { pathwaysCard(it, s.reference, s.tr) }
        o.merit?.let { standingCard(it, s.programme.entryRoutes, s.programme.averageMerit) }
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
            page.items.forEachIndexed { i, p -> infoCard(s.names(p.name), activity.programmeMeta(p, s.reference, withInstitution = false), tones[i % tones.size], radius = 18, titleSize = 17f) { openProgramme(p.id) } }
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
internal fun android.app.Activity.openLink(url: String) {
    try {
        startActivity(Intent(Intent.ACTION_VIEW, url.toUri()))
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(this, R.string.detail_no_browser, Toast.LENGTH_SHORT).show()
    }
}
