package my.utem.ftmk.edulaunch.roadmap

import android.os.Bundle
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.Toast
import androidx.annotation.StringRes
import androidx.lifecycle.lifecycleScope
import java.text.NumberFormat
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.AcademicRecord
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.CareerGroup
import my.utem.ftmk.edulaunch.data.CareerOption
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Eligibility
import my.utem.ftmk.edulaunch.data.Me
import my.utem.ftmk.edulaunch.data.Plan
import my.utem.ftmk.edulaunch.data.PlanStep
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.Programme
import my.utem.ftmk.edulaunch.data.Recommendation
import my.utem.ftmk.edulaunch.data.RecommendationApi
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.data.Route
import my.utem.ftmk.edulaunch.data.degreeOptions
import my.utem.ftmk.edulaunch.data.diplomaCareers
import my.utem.ftmk.edulaunch.data.diplomaRecord
import my.utem.ftmk.edulaunch.data.isDiplomaHolder
import my.utem.ftmk.edulaunch.data.payCompared
import my.utem.ftmk.edulaunch.data.programmeCareers
import my.utem.ftmk.edulaunch.data.reachable
import my.utem.ftmk.edulaunch.data.salaryFor
import my.utem.ftmk.edulaunch.data.salaryRange
import my.utem.ftmk.edulaunch.data.shortProgrammeName
import my.utem.ftmk.edulaunch.data.streamOptions
import my.utem.ftmk.edulaunch.discover.QuizActivity
import my.utem.ftmk.edulaunch.explore.Load
import my.utem.ftmk.edulaunch.explore.RecommendationsActivity
import my.utem.ftmk.edulaunch.explore.english
import my.utem.ftmk.edulaunch.explore.levelName
import my.utem.ftmk.edulaunch.explore.loadInto
import my.utem.ftmk.edulaunch.explore.openProgramme
import my.utem.ftmk.edulaunch.explore.optional
import my.utem.ftmk.edulaunch.explore.ready
import my.utem.ftmk.edulaunch.explore.waiting
import my.utem.ftmk.edulaunch.home.AcademicProfileActivity
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Tab
import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import my.utem.ftmk.edulaunch.onboarding.Qualification
import my.utem.ftmk.edulaunch.system.SessionExpiredActivity
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.enableWhen
import my.utem.ftmk.edulaunch.ui.fill
import my.utem.ftmk.edulaunch.ui.fixed
import my.utem.ftmk.edulaunch.ui.openOnce

// Figma section "7 · Roadmap", working as the website's "Roadmap saya" does (apps/web/app/[lang]/(portal)/roadmap):
// the road from where the student is now, opened one branch at a time (routes, then programmes, then careers), with
// the details of the box they press. The plan in three steps sits above it and the next thing to do below.
// Nothing is invented: a branch without data says so.

private const val PER_ROUTE = 3

/** What a box on the chart is, and what its details show. */
private sealed interface Info {
    data object Now : Info
    data class RouteBox(val route: String, val count: Int) : Info
    data class Stream(val programmeId: String, val fit: String?) : Info
    data object Interest : Info
    data class ProgrammeBox(val programmeId: String, val name: String, val institution: String, val level: String, val semesters: Int?, val eligibility: Eligibility?, val merit: Pair<Int, Double>?, val studyLevel: String) : Info
    /** [programmeId] null: a career to start with a diploma ("work now"). */
    data class Career(val option: CareerOption, val programmeId: String?, val line: Boolean?) : Info
    data class Work(val pay: Pair<Double, Double>?, val hasResult: Boolean, val hasField: Boolean) : Info
    data class Degree(val hasResult: Boolean) : Info
    data class Both(val compared: Pair<Pair<Double, Double>, Pair<Double, Double>>?) : Info
    data class More(val count: Int) : Info
}

private enum class Look { NOW, PLAN, PLAIN, MUTED }

private class Node(val id: String, val title: String, val sub: String?, val look: Look, val info: Info, val children: List<Node> = emptyList(), val lazy: Boolean = false)

/** M10 / Roadmap, M / Roadmap · Tingkatan 1–3 and M / Roadmap · Lepasan Diploma: one screen for every level. */
class RoadmapActivity : BlockActivity(Tab.ROADMAP, gap = 14) {
    private class Data(
        val me: Me,
        val items: List<Recommendation>,
        val saved: Set<String>,
        val plan: Plan,
        val records: List<AcademicRecord>,
        val interestDone: Boolean,
        val reference: Reference?,
        val planProgramme: Programme?,
        val diploma: AcademicRecord?,
        val diplomaGroups: List<CareerGroup>,
        val tr: (String) -> String,
    )

    private var state: Load<Data> = Load.Loading
    /** The open boxes, from the root down (one per column). */
    private var path = listOf<String>()
    private var opened = false
    private val careers = mutableMapOf<String, Load<List<CareerOption>>>()
    private var saving = false
    private var allSteps = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onRestart() {
        super.onRestart()
        load(quietly = state is Load.Ready) // the level, results or saved programmes may have changed
    }

    private fun load(quietly: Boolean = false) = loadInto({
        val english = english
        val recs = optional { RecommendationApi.list().items }
        val saved = optional { ProfileApi.savedProgrammes().map { it.programmeId }.toSet() }
        val plan = optional { ProfileApi.plan() }
        val records = optional { ProfileApi.records() }
        val interest = optional { ProfileApi.interests() }
        val reference = optional { CatalogueApi.reference() }
        val tr = async { CatalogueApi.translator(english) }
        val me = ProfileApi.me()
        val shownPlan = plan.await() ?: Plan(emptyList())
        val planProgramme = shownPlan.programme?.programmeId?.let { id -> optional { CatalogueApi.programme(id).first } }
        val diploma = if (isDiplomaHolder(me.educationLevel, me.higherQualification)) diplomaRecord(records.await().orEmpty()) else null
        val groups = diploma?.details?.necCode?.let { nec -> optional { CatalogueApi.careers(nec) }.await() }?.takeIf { it.match != "none" }?.groups.orEmpty()
        Data(me, recs.await().orEmpty(), saved.await().orEmpty(), shownPlan, records.await().orEmpty(), interest.await()?.done == true,
            reference.await(), planProgramme?.await(), diploma, groups, tr.await())
    }, quietly) { loaded ->
        state = loaded
        val data = loaded.ready
        if (data != null && !opened) {
            opened = true
            path = planPath(tree(data))
            path.lastOrNull()?.let { id -> tree(data).find(id)?.let { if (it.lazy) loadCareers(it) } }
        }
        rebuild()
    }

    override fun Blocks.build() {
        eyebrow(R.string.roadmap_eyebrow)
        title(R.string.roadmap_title)
        intro(R.string.roadmap_intro)
        if (waiting(state, R.string.roadmap_loading) { load() }) return
        val data = state.ready ?: return
        if (data.me.educationLevel == null) {
            card(radius = 18, padding = 18, innerGap = 10) {
                intro(R.string.roadmap_need_level, 15f)
                button(R.string.roadmap_choose_level, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 14) { openOnce(AcademicProfileActivity::class.java) }
            }
            return
        }
        val school = data.me.educationLevel == "form1_3"
        if (!school) planSteps(data)
        chart(data)
        nextStep(data)
    }

    // ---- The plan in three steps ----

    private fun Blocks.planSteps(data: Data) = card(radius = 18, padding = 16, innerGap = 8) {
        val diplomaHolder = isDiplomaHolder(data.me.educationLevel, data.me.higherQualification)
        val plan = data.plan
        val route = plan.route?.let(::routeTitle)
        val routeName = when {
            diplomaHolder && plan.route == "degree" -> str(R.string.roadmap_tree_nodes_paths_degree)
            route != null -> str(route)
            plan.career != null && plan.programme == null && diplomaHolder -> str(R.string.roadmap_tree_nodes_paths_work)
            else -> null
        }
        val programme = data.planProgramme?.let { data.tr(it.name) } ?: plan.programme?.label ?: if (routeName != null && plan.programme == null && plan.career != null) "—" else null
        text(str(R.string.roadmap_tree_steps_title), 17f, R.font.outfit_semibold)
        listOf(
            R.string.roadmap_tree_steps_route to routeName,
            R.string.roadmap_tree_steps_programme to programme,
            R.string.roadmap_tree_steps_career to plan.career?.let { careerShown(it, data) },
        ).forEachIndexed { i, (label, value) ->
            val number = textView("${i + 1}", 13f, R.font.outfit_bold, if (value != null) R.color.white else R.color.navy).apply {
                gravity = Gravity.CENTER
                background = rounded(if (value != null) Tone.GREEN else Tone.BG, 999)
            }
            val texts = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
            texts.addView(textView(str(label), 12f, color = R.color.muted))
            texts.addView(textView(value ?: str(R.string.roadmap_tree_steps_empty), 15f, R.font.outfit_semibold, if (value != null) R.color.navy else R.color.muted))
            add(LinearLayout(activity).apply {
                gravity = Gravity.CENTER_VERTICAL
                addView(number, LinearLayout.LayoutParams(dp(28), dp(28)))
                addView(texts, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(12) })
            })
        }
        val hint = when {
            plan.career != null -> R.string.roadmap_tree_steps_hint_done
            plan.programme != null -> R.string.roadmap_tree_steps_hint_career
            else -> R.string.roadmap_tree_steps_hint_route
        }
        text(str(hint), 13f, color = R.color.muted)
        if (plan.steps.isNotEmpty()) button(R.string.roadmap_tree_steps_clear, R.drawable.ic_refresh, style = ButtonStyle.OUTLINED, radius = 14) { savePlan(emptyList()) }
            .enableWhen(!saving)
    }

    // ---- The chart ----

    private fun Blocks.chart(data: Data) = card(radius = 18, padding = 16, innerGap = 8) {
        text(str(R.string.roadmap_tree_label), 17f, R.font.outfit_bold)
        text(str(R.string.roadmap_tree_intro), 13f, color = R.color.muted, top = 2)
        chips(listOf(
            ChipSpec(str(R.string.roadmap_tree_legend_plan), Tone.MINT_SOFT, sizeSp = 12f, padH = 8, padV = 3),
            ChipSpec(str(R.string.roadmap_tree_legend_muted), Tone.BG, sizeSp = 12f, padH = 8, padV = 3, textColor = R.color.muted),
        ))
        val root = tree(data)
        node(root, data, depth = 0)
    }

    /** A box, its details when it is open, and its children below it (indented) when it is on the open path. */
    private fun Blocks.node(n: Node, data: Data, depth: Int) {
        val open = n.id in path
        val isLast = path.lastOrNull() == n.id
        val box = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(10), dp(14), dp(10))
            minimumHeight = dp(48)
            background = when (n.look) {
                Look.NOW -> rounded(Tone.NAVY, 12)
                Look.PLAN -> rounded(Tone.MINT_SOFT, 12, Tone.GREEN, if (open) 2 else 1)
                Look.MUTED -> rounded(Tone.BG, 12, Tone.LINE)
                Look.PLAIN -> rounded(if (open) Tone.BLUE else Tone.WHITE, 12, if (open) Tone.NAVY else Tone.LINE, if (open) 2 else 1)
            }
            val light = n.look == Look.NOW
            addView(textView(n.title, 15f, R.font.outfit_semibold, if (light) R.color.white else if (n.look == Look.MUTED) R.color.muted else R.color.navy))
            n.sub?.let { addView(textView(it, 12f, color = if (light) R.color.faded else R.color.muted)) }
            isSelected = open
            contentDescription = listOfNotNull(n.title, n.sub, if (n.look == Look.PLAN) str(R.string.roadmap_tree_legend_plan) else null).joinToString(", ")
        }
        clickable(box) { toggle(n, depth) }
        add(box, top = if (depth == 0) 10 else 6).also { (it.layoutParams as LinearLayout.LayoutParams).marginStart = dp(depth.coerceAtMost(3) * 14) }
        if (isLast || (open && n.info is Info.Now)) details(n, data, depth)
        if (!open) return
        val children = if (n.lazy) (careers[programmeIdOf(n)] as? Load.Ready)?.value?.let { careerNodes(it, n, data) }.orEmpty() else n.children
        if (n.lazy) when (val c = careers[programmeIdOf(n)]) {
            null, Load.Loading -> indented(depth + 1) { text(str(R.string.roadmap_tree_loading), 13f, color = R.color.muted) }
            is Load.Failed -> indented(depth + 1) { text(str(R.string.roadmap_tree_save_error), 13f, color = R.color.muted) }
            is Load.Ready -> if (c.value.isEmpty()) indented(depth + 1) { text(str(R.string.roadmap_tree_nodes_no_match), 13f, color = R.color.muted) }
        }
        children.forEach { node(it, data, depth + 1) }
    }

    private fun Blocks.indented(depth: Int, content: Blocks.() -> Unit) {
        val box = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        Blocks(activity, box, 6).content()
        add(box, 4).also { (it.layoutParams as LinearLayout.LayoutParams).marginStart = dp(depth.coerceAtMost(3) * 14) }
    }

    private fun toggle(n: Node, depth: Int) {
        path = if (n.id in path && path.last() == n.id) path.take(depth) else path.take(depth) + n.id
        if (n.lazy && n.id in path) loadCareers(n)
        rebuild()
    }

    /** The saved career is kept under its Malay title; show the name in the app's language when we have it. */
    private fun careerShown(title: String, data: Data): String =
        careers.values.firstNotNullOfOrNull { (it as? Load.Ready)?.value?.find { o -> o.title == title }?.shownTitle }
            ?: data.diplomaGroups.find { it.title == title }?.title(english)
            ?: title

    private fun programmeIdOf(n: Node) = (n.info as? Info.ProgrammeBox)?.programmeId.orEmpty()

    /** Careers under a programme: its official list first, then MASCO groups for its field. */
    private fun loadCareers(n: Node) {
        val info = n.info as? Info.ProgrammeBox ?: return
        if (careers[info.programmeId] is Load.Ready) return
        careers[info.programmeId] = Load.Loading
        lifecycleScope.launch {
            careers[info.programmeId] = try {
                val (programme, details) = CatalogueApi.programme(info.programmeId)
                val nec = details.necCode ?: programme.necCode
                val groups = nec?.let { runCatching { CatalogueApi.careers(it) }.getOrNull() }?.takeIf { it.match != "none" }?.groups.orEmpty()
                Load.Ready(programmeCareers(programme.studyLevel, details.careers, groups, english))
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                Load.Failed(offline = false)
            }
            rebuild()
        }
    }

    private fun careerNodes(options: List<CareerOption>, parent: Node, data: Data): List<Node> {
        val info = parent.info as Info.ProgrammeBox
        val line = when (info.studyLevel) { "degree" -> true; "diploma" -> false; else -> null }
        val planCareer = data.plan.career.takeIf { data.plan.programme?.programmeId == info.programmeId }
        return options.map { o -> careerNode(o, info.programmeId, line, o.title == planCareer) }
    }

    private fun careerNode(o: CareerOption, programmeId: String?, line: Boolean?, onPlan: Boolean): Node {
        val salary = line?.let { o.group?.salaryFor(it) }
        return Node("c:${programmeId ?: "work"}:${o.title}", o.shownTitle, salary?.let(::ringgit), if (onPlan) Look.PLAN else Look.PLAIN, Info.Career(o, programmeId, line))
    }

    // ---- Building the tree (apps/web/lib/roadmap/tree.ts) ----

    private fun tree(data: Data): Node {
        val me = data.me
        val children = when {
            me.educationLevel == "form1_3" -> streamNodes(data)
            isDiplomaHolder(me.educationLevel, me.higherQualification) -> diplomaPaths(data)
            else -> Route.forLevel(me.educationLevel).map { routeNode(data, it) }
        }
        return Node("now", nowLabel(me), null, Look.NOW, Info.Now, children)
    }

    private fun nowLabel(me: Me): String {
        val level = EducationLevel.entries.find { it.apiValue == me.educationLevel }
        val qualification = Qualification.entries.find { it.apiValue == me.higherQualification }
        return when {
            me.educationLevel == "form1_3" && me.formYear != null -> getString(R.string.academic_form_n, me.formYear)
            qualification != null -> getString(qualification.label)
            level != null -> getString(level.title)
            else -> "—"
        }
    }

    private fun programmeNode(data: Data, r: Recommendation?, p: Programme?): Node {
        val id = r?.programmeId ?: p!!.id
        val name = data.tr(r?.name ?: p!!.name)
        val institutionId = r?.institutionId ?: p?.institutionId
        val studyLevel = r?.studyLevel ?: p!!.studyLevel
        val status = r?.eligibility
        val sub = listOfNotNull(data.reference?.institution(institutionId)?.shortName, status?.let { getString(eligibilityName(it)) }).joinToString(" · ").ifEmpty { null }
        val merit = (r?.averageMerit ?: p?.averageMerit)?.let { it.intakeYear to it.value }
        return Node("p:$id", shortProgrammeName(name), sub, if (data.plan.programme?.programmeId == id) Look.PLAN else Look.PLAIN,
            Info.ProgrammeBox(id, name, data.reference?.institution(institutionId)?.name ?: "—", getString(levelName(studyLevel)), r?.durationSemesters ?: p?.durationSemesters, status, merit, studyLevel),
            lazy = true)
    }

    /** The best reachable programmes on a route, the plan's programme kept in, and "+N more". */
    private fun programmesOn(data: Data, matches: List<Recommendation>, route: String): List<Node> {
        val top = matches.take(PER_ROUTE)
        val nodes = top.map { programmeNode(data, it, null) }.toMutableList()
        val plan = data.planProgramme
        if (plan != null && Route.ofLevel(plan.studyLevel) == route && top.none { it.programmeId == plan.id }) {
            nodes.add(0, programmeNode(data, data.items.find { it.programmeId == plan.id }, plan))
        }
        val rest = matches.size - top.size
        if (rest > 0) nodes += Node("more:$route", getString(R.string.roadmap_tree_nodes_more).fill("count" to rest), null, Look.PLAIN, Info.More(rest))
        return nodes
    }

    private fun routeNode(data: Data, route: String): Node {
        val matches = reachable(data.items, route)
        val children = programmesOn(data, matches, route)
        val look = when {
            children.any { it.look == Look.PLAN } -> Look.PLAN
            matches.isNotEmpty() || children.isNotEmpty() -> Look.PLAIN
            else -> Look.MUTED
        }
        val sub = if (matches.isNotEmpty()) getString(R.string.roadmap_tree_nodes_reachable).fill("count" to matches.size) else getString(R.string.roadmap_tree_nodes_no_match)
        return Node("r:$route", routeTitle(route)?.let(::getString) ?: route, sub, look, Info.RouteBox(route, matches.size), children)
    }

    private fun streamNodes(data: Data): List<Node> {
        val streams = streamOptions(data.items, PER_ROUTE)
        if (streams.isEmpty()) return listOf(Node("interest", getString(R.string.roadmap_tree_nodes_take_interest), null, Look.MUTED, Info.Interest))
        return streams.map { s ->
            val fit = s.interest?.level?.name?.lowercase()
            Node("s:${s.programmeId}", data.tr(s.name), fit?.let { getString(fitName(it)) }, Look.PLAIN, Info.Stream(s.programmeId, fit))
        }
    }

    private fun diplomaPaths(data: Data): List<Node> {
        val hasResult = data.diploma != null
        val nec = data.diploma?.details?.necCode
        val work = diplomaCareers(data.diplomaGroups)
        val degrees = degreeOptions(data.items)
        val english = english
        val planCareerAlone = data.plan.career.takeIf { data.plan.programme == null }
        val workChildren = work.take(4).map { g -> careerNode(CareerOption(g.title, g.title(english), g), null, false, g.title == planCareerAlone) }
        val degreeChildren = programmesOn(data, degrees, "degree")
        val pay = salaryRange(work, false)?.let { it.min to it.max }
        val workSub = when {
            !hasResult -> getString(R.string.roadmap_tree_nodes_add_result)
            nec == null -> getString(R.string.roadmap_tree_nodes_choose_field)
            work.isNotEmpty() -> getString(R.string.roadmap_tree_nodes_careers).fill("count" to work.size)
            else -> getString(R.string.roadmap_tree_nodes_preparing)
        }
        val compared = payCompared(work)?.let { (d, g) -> (d.min to d.max) to (g.min to g.max) }
        return listOf(
            Node("path:work", getString(R.string.roadmap_tree_nodes_paths_work), workSub,
                if (workChildren.any { it.look == Look.PLAN }) Look.PLAN else if (work.isNotEmpty()) Look.PLAIN else Look.MUTED,
                Info.Work(pay, hasResult, nec != null), workChildren),
            Node("path:degree", getString(R.string.roadmap_tree_nodes_paths_degree),
                if (!hasResult) getString(R.string.roadmap_tree_nodes_add_result) else if (degrees.isNotEmpty()) getString(R.string.roadmap_tree_nodes_degrees).fill("count" to degrees.size) else getString(R.string.roadmap_tree_nodes_no_match),
                if (degreeChildren.any { it.look == Look.PLAN }) Look.PLAN else if (degrees.isNotEmpty()) Look.PLAIN else Look.MUTED,
                Info.Degree(hasResult), degreeChildren),
            Node("path:both", getString(R.string.roadmap_tree_nodes_paths_both), getString(R.string.roadmap_tree_nodes_both_sub), Look.PLAIN, Info.Both(compared)),
        )
    }

    /** The ids from the root to the plan's programme (and its career), to open the chart where the student left it. */
    private fun planPath(root: Node): List<String> {
        fun walk(node: Node, trail: List<String>): List<String>? {
            for (child in node.children) {
                if (child.look == Look.PLAN && (child.info is Info.ProgrammeBox || child.info is Info.Career)) return trail + child.id
                if (child.look == Look.PLAN) walk(child, trail + child.id)?.let { return it }
            }
            return null
        }
        return listOf(root.id) + (walk(root, emptyList()) ?: emptyList())
    }

    private fun Node.find(id: String): Node? = if (this.id == id) this else children.firstNotNullOfOrNull { it.find(id) }

    // ---- The details of the open box ----

    private fun Blocks.details(n: Node, data: Data, depth: Int) = indented(depth) {
        card(Tone.BG, radius = 14, padding = 14, innerGap = 6, top = 0) {
            when (val info = n.info) {
                Info.Now -> {
                    intro(R.string.roadmap_tree_now_body, 14f)
                    button(R.string.roadmap_tree_now_change, R.drawable.ic_action_pencil, style = ButtonStyle.OUTLINED, radius = 12) { openOnce(AcademicProfileActivity::class.java) }
                }
                is Info.RouteBox -> {
                    routeDetail(info.route)?.let { intro(it, 14f) }
                    text(str(R.string.roadmap_tree_route_matches), 14f, R.font.outfit_semibold)
                    intro(if (info.count > 0) str(R.string.roadmap_tree_route_count).fill("count" to info.count) else str(R.string.roadmap_tree_route_none), 14f)
                    if (info.count > 0) intro(R.string.roadmap_tree_route_pick, 13f)
                    else button(R.string.roadmap_tree_route_complete, R.drawable.ic_action_document, style = ButtonStyle.OUTLINED, radius = 12) { openOnce(AcademicProfileActivity::class.java) }
                    button(R.string.roadmap_tree_route_all, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.PLAIN, radius = 12) { openOnce(RecommendationsActivity::class.java) }
                }
                is Info.Stream -> {
                    info.fit?.let { pairs(listOf(str(R.string.roadmap_tree_stream_fit) to str(fitLevel(it))), 14f) }
                    button(R.string.roadmap_tree_stream_open, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 12) { openProgramme(info.programmeId) }
                }
                Info.Interest -> {
                    intro(R.string.roadmap_tree_stream_interest_body, 14f)
                    button(R.string.roadmap_tree_stream_interest, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 12) { openOnce(QuizActivity::class.java) }
                }
                is Info.ProgrammeBox -> programmeDetails(info, data)
                is Info.Career -> careerDetails(info, data)
                is Info.Work -> {
                    intro(R.string.roadmap_tree_work_body, 14f)
                    info.pay?.let { (min, max) -> pairs(listOf(str(R.string.roadmap_tree_work_pay) to "${ringgit(min)} – ${ringgit(max)}"), 14f) }
                    when {
                        !info.hasResult -> button(R.string.roadmap_tree_add_result, R.drawable.ic_action_document, radius = 12) { openOnce(AcademicProfileActivity::class.java) }
                        !info.hasField -> button(R.string.roadmap_tree_work_choose_field, R.drawable.ic_action_pencil, radius = 12) { openOnce(AcademicProfileActivity::class.java) }
                        else -> intro(R.string.roadmap_tree_work_pick, 13f)
                    }
                }
                is Info.Degree -> {
                    intro(R.string.roadmap_tree_degree_body, 14f)
                    if (!info.hasResult) button(R.string.roadmap_tree_degree_complete, R.drawable.ic_action_document, radius = 12) { openOnce(AcademicProfileActivity::class.java) }
                    else intro(R.string.roadmap_tree_degree_pick, 13f)
                }
                is Info.Both -> {
                    intro(R.string.roadmap_tree_both_body, 14f)
                    info.compared?.let { (now, later) ->
                        text(str(R.string.roadmap_tree_both_compare), 14f, R.font.outfit_semibold)
                        pairs(listOf(
                            str(R.string.roadmap_tree_both_now) to "${ringgit(now.first)} – ${ringgit(now.second)}",
                            str(R.string.roadmap_tree_both_later) to "${ringgit(later.first)} – ${ringgit(later.second)}",
                        ), 14f)
                    }
                }
                is Info.More -> {
                    intro(str(R.string.roadmap_tree_more_body).fill("count" to info.count), 14f)
                    button(R.string.roadmap_tree_route_all, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 12) { openOnce(RecommendationsActivity::class.java) }
                }
            }
        }
    }

    private fun Blocks.programmeDetails(info: Info.ProgrammeBox, data: Data) {
        text(info.name, 16f, R.font.outfit_semibold)
        pairs(listOfNotNull(
            str(R.string.roadmap_tree_programme_institution) to info.institution,
            str(R.string.roadmap_tree_programme_level) to info.level,
            info.semesters?.let { str(R.string.roadmap_tree_programme_duration) to str(R.string.roadmap_tree_programme_semesters).fill("count" to it) },
            info.eligibility?.let { str(R.string.roadmap_tree_programme_status) to str(eligibilityName(it)) },
            info.merit?.let { (year, value) -> str(R.string.roadmap_tree_programme_merit).fill("year" to year) to value.fixed() },
        ), 13f, R.font.outfit_regular)
        val isTarget = data.plan.programme?.programmeId == info.programmeId
        intro(if (isTarget) R.string.roadmap_tree_programme_is_target else R.string.roadmap_tree_programme_hint, 13f)
        if (!isTarget) button(if (saving) R.string.roadmap_tree_saving else R.string.roadmap_tree_programme_choose, R.drawable.ic_action_check, radius = 12) {
            choose(info.programmeId, info.name, info.studyLevel, null)
        }.enableWhen(!saving)
        button(R.string.roadmap_tree_programme_open, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 12) { openProgramme(info.programmeId) }
    }

    private fun Blocks.careerDetails(info: Info.Career, data: Data) {
        val g = info.option.group
        text(info.option.shownTitle, 16f, R.font.outfit_semibold)
        val salary = info.line?.let { line -> g?.salaries?.find { (q, _) -> Regex(if (line) "ijazah|degree" else "diploma", RegexOption.IGNORE_CASE).containsMatchIn(q) } }
        pairs(listOfNotNull(
            salary?.let { (q, amount) -> str(R.string.roadmap_tree_career_salary).fill("qualification" to q) to ringgit(amount) },
            g?.takeIf { it.critical }?.let { str(R.string.roadmap_tree_career_demand) to str(R.string.roadmap_tree_career_critical) },
        ), 13f, R.font.outfit_regular)
        val english = activity.english
        g?.occupations?.take(3)?.takeIf { it.isNotEmpty() }?.let { jobs ->
            text(str(R.string.roadmap_tree_career_examples), 13f, R.font.outfit_semibold)
            jobs.forEach { (ms, en) -> marked("•", if (english && !en.isNullOrBlank()) en else ms, R.color.navy, top = 2) }
        }
        val chosen = data.plan.career == info.option.title &&
            (if (info.programmeId == null) data.plan.programme == null else data.plan.programme?.programmeId == info.programmeId)
        if (chosen) text(str(R.string.roadmap_tree_career_chosen), 14f, R.font.outfit_semibold, R.color.green)
        else button(if (saving) R.string.roadmap_tree_saving else R.string.roadmap_tree_career_choose, R.drawable.ic_action_check, radius = 12) {
            val programmeId = info.programmeId
            if (programmeId == null) savePlan(listOf(PlanStep("career", info.option.title)))
            else {
                val box = tree(data).find("p:$programmeId")?.info as? Info.ProgrammeBox
                choose(programmeId, box?.name ?: data.planProgramme?.name.orEmpty(), box?.studyLevel ?: data.planProgramme?.studyLevel.orEmpty(), info.option.title)
            }
        }.enableWhen(!saving)
        text(str(if (g != null) R.string.roadmap_tree_career_source_masco else R.string.roadmap_tree_career_source_epanduan), 11f, color = R.color.muted)
    }

    /** A target programme (with its route), and a career under it when one is picked. */
    private fun choose(programmeId: String, name: String, studyLevel: String, career: String?) {
        val route = Route.ofLevel(studyLevel)
        savePlan(listOfNotNull(
            route?.let { PlanStep("route", it) },
            PlanStep("programme", name, programmeId),
            career?.let { PlanStep("career", it) },
        ))
    }

    private fun savePlan(steps: List<PlanStep>) {
        saving = true; rebuild()
        lifecycleScope.launch {
            try {
                ProfileApi.savePlan(steps)
                if (steps.isEmpty()) { opened = false; path = emptyList() }
                load(quietly = true)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if ((e as? ApiException)?.status == 401) openOnce(SessionExpiredActivity::class.java)
                Toast.makeText(this@RoadmapActivity, R.string.roadmap_tree_save_error, Toast.LENGTH_SHORT).show()
            }
            saving = false
            rebuild()
        }
    }

    // ---- What to do next ----

    private class Action(val text: String, val done: Boolean, val go: () -> Unit)

    private fun Blocks.nextStep(data: Data) = card(Tone.BLUE, radius = 18, padding = 16, innerGap = 8) {
        val me = data.me
        val school = me.educationLevel == "form1_3"
        val hasResults = if (school) data.records.any { it.qualification == "school" }
        else data.records.any { it.qualification == "spm" || it.qualification == me.higherQualification }
        val target = data.planProgramme
        val rec = target?.let { t -> data.items.find { it.programmeId == t.id } }
        val targetName = target?.let { data.tr(it.name) }
        val actions = buildList {
            add(Action(str(R.string.roadmap_actions_results), hasResults) { openOnce(AcademicProfileActivity::class.java) })
            add(Action(str(R.string.roadmap_actions_interest), data.interestDone) { openOnce(QuizActivity::class.java) })
            if (!school && target != null) {
                add(Action(str(R.string.roadmap_actions_check).fill("programme" to targetName), rec?.eligibility == Eligibility.ELIGIBLE) { openProgramme(target.id) })
                add(Action(str(R.string.roadmap_actions_save).fill("programme" to targetName), target.id in data.saved) { openProgramme(target.id) })
            }
            if (me.educationLevel == "form4_5") add(Action(str(R.string.roadmap_actions_targets), data.records.any { it.kind == "target" }) { openOnce(AcademicProfileActivity::class.java) })
        }
        text(str(R.string.roadmap_tree_next_title), 17f, R.font.outfit_bold)
        val next = actions.firstOrNull { !it.done }
        if (next != null) button(next.text, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.PLAIN, radius = 12) { next.go() }
            .apply { gravity = Gravity.START or Gravity.CENTER_VERTICAL; setPadding(dp(14), 0, dp(14), 0) }
        else intro(R.string.roadmap_tree_next_done, 14f)
        text(str(R.string.roadmap_tree_next_all).fill("count" to actions.size) + if (allSteps) "  ▴" else "  ▾", 13f, R.font.outfit_semibold, R.color.muted).also {
            it.minHeight = dp(40); it.gravity = Gravity.CENTER_VERTICAL
            clickable(it) { allSteps = !allSteps; rebuild() }
        }
        if (allSteps) actions.forEach { a ->
            val line = textView((if (a.done) "✓  " else "○  ") + a.text, 14f, if (a.done) R.font.outfit_regular else R.font.outfit_semibold, if (a.done) R.color.muted else R.color.navy).apply {
                minHeight = dp(40); gravity = Gravity.CENTER_VERTICAL
                if (a.done) paintFlags = paintFlags or android.graphics.Paint.STRIKE_THRU_TEXT_FLAG
                if (a.done) contentDescription = str(R.string.roadmap_actions_done_label) + " " + a.text
            }
            clickable(line) { a.go() }
            add(line, 0)
        }
    }

}

private fun ringgit(amount: Double): String = "RM" + NumberFormat.getIntegerInstance(Locale.US).format(amount)

@StringRes
private fun routeTitle(route: String): Int? = when (route) {
    "form4_stream" -> R.string.roadmap_routes_form4_stream_name
    "spm" -> R.string.roadmap_routes_spm_name
    "foundation" -> R.string.roadmap_routes_foundation_name
    "matriculation" -> R.string.roadmap_routes_matriculation_name
    "stpm" -> R.string.roadmap_routes_stpm_name
    "diploma" -> R.string.roadmap_routes_diploma_name
    "tvet" -> R.string.roadmap_routes_tvet_name
    "degree" -> R.string.roadmap_routes_degree_name
    else -> null
}

@StringRes
private fun routeDetail(route: String): Int? = when (route) {
    "form4_stream" -> R.string.roadmap_routes_form4_stream_detail
    "spm" -> R.string.roadmap_routes_spm_detail
    "foundation" -> R.string.roadmap_routes_foundation_detail
    "matriculation" -> R.string.roadmap_routes_matriculation_detail
    "stpm" -> R.string.roadmap_routes_stpm_detail
    "diploma" -> R.string.roadmap_routes_diploma_detail
    "tvet" -> R.string.roadmap_routes_tvet_detail
    "degree" -> R.string.roadmap_routes_degree_detail
    else -> null
}

private fun eligibilityName(status: Eligibility) = when (status) {
    Eligibility.ELIGIBLE -> R.string.roadmap_tree_programme_eligibility_eligible
    Eligibility.ALMOST -> R.string.roadmap_tree_programme_eligibility_almost
    Eligibility.NOT_YET -> R.string.roadmap_tree_programme_eligibility_not_yet
}

private fun fitName(level: String) = when (level) {
    "high" -> R.string.roadmap_tree_nodes_interest_fit_high
    "medium" -> R.string.roadmap_tree_nodes_interest_fit_medium
    else -> R.string.roadmap_tree_nodes_interest_fit_low
}

private fun fitLevel(level: String) = when (level) {
    "high" -> R.string.roadmap_tree_stream_levels_high
    "medium" -> R.string.roadmap_tree_stream_levels_medium
    else -> R.string.roadmap_tree_stream_levels_low
}
