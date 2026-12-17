package my.utem.ftmk.edulaunch.home

import android.os.Bundle
import androidx.annotation.StringRes
import kotlinx.coroutines.async
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Eligibility
import my.utem.ftmk.edulaunch.data.EligibilityAnswer
import my.utem.ftmk.edulaunch.data.Programme
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.RecommendationApi
import my.utem.ftmk.edulaunch.data.Reference
import my.utem.ftmk.edulaunch.data.SavedProgramme
import my.utem.ftmk.edulaunch.explore.CompareActivity
import my.utem.ftmk.edulaunch.explore.ExploreActivity
import my.utem.ftmk.edulaunch.explore.Load
import my.utem.ftmk.edulaunch.explore.RecommendationsActivity
import my.utem.ftmk.edulaunch.explore.buttonPair
import my.utem.ftmk.edulaunch.explore.english
import my.utem.ftmk.edulaunch.explore.loadInto
import my.utem.ftmk.edulaunch.explore.openProgramme
import my.utem.ftmk.edulaunch.explore.optional
import my.utem.ftmk.edulaunch.explore.programmeMeta
import my.utem.ftmk.edulaunch.explore.ready
import my.utem.ftmk.edulaunch.explore.saveButton
import my.utem.ftmk.edulaunch.explore.statusChip
import my.utem.ftmk.edulaunch.explore.waiting
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.openOnce
import my.utem.ftmk.edulaunch.ui.shortDate

/** Programmes read and shown at a time (each one is a call of its own). */
private const val PAGE = 12

/** M / Pilihan yang anda simpan: the programmes saved for this account, newest first, with where the student stands. */
class SavedActivity : BlockActivity(Tab.EXPLORE, gap = 14) {
    /** [programme] is null when it is no longer in the catalogue; [unread] when it could not be read just now. */
    private class Row(val saved: SavedProgramme, val programme: Programme?, val unread: Boolean, val status: Eligibility?, @get:StringRes val cannotCheck: Int?) {
        /** A programme unsaved here stays in view until the next visit, so it can be saved back. */
        var on = true
    }

    private class Shown(val total: Int, val rows: List<Row>, val reference: Reference?, val tr: (String) -> String)

    private var state: Load<Shown> = Load.Loading
    private var limit = PAGE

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
        val recommended = optional { RecommendationApi.list().items.associate { it.programmeId to it.eligibility } }
        val reference = optional { CatalogueApi.reference() }
        val tr = async { CatalogueApi.translator(english) }
        val saved = ProfileApi.savedProgrammes()
        val known = recommended.await().orEmpty()
        val rows = saved.take(limit).map { s ->
            async {
                val answer = if (s.programmeId in known) null else optional { RecommendationApi.eligibility(s.programmeId) }
                var unread = false
                val programme = try {
                    CatalogueApi.programme(s.programmeId).first
                } catch (e: ApiException) {
                    unread = e.status != 404
                    null
                }
                val checked = answer?.await()
                Row(s, programme, unread, known[s.programmeId] ?: (checked as? EligibilityAnswer.Checked)?.status, when (checked) {
                    is EligibilityAnswer.NoRoute -> R.string.saved_cannot_check_no_route
                    is EligibilityAnswer.NoResults -> R.string.saved_cannot_check_no_results
                    EligibilityAnswer.NoRequirement -> R.string.saved_cannot_check_no_requirement
                    else -> null
                })
            }
        }.map { it.await() }
        Shown(saved.size, rows, reference.await(), tr.await())
    }, quietly) { state = it; rebuild() }

    override fun Blocks.build() {
        eyebrow(R.string.saved_eyebrow)
        title(R.string.saved_title)
        intro(R.string.saved_intro)
        if (waiting(state, R.string.saved_loading, R.string.saved_unavailable) { load() }) return
        val s = state.ready ?: return
        if (s.rows.isEmpty()) return empty()

        // Follows the Save buttons below: an unsaved programme stays on the page, so it can be saved again.
        fun count() = say(R.string.saved_count, "count" to s.total - s.rows.count { !it.on })
        val shownCount = text(count(), 14f, R.font.outfit_semibold)
        if (s.total >= 2) button(R.string.saved_compare, R.drawable.ic_action_columns) { openOnce(CompareActivity::class.java) }
        s.rows.forEach { row -> programme(row, s) { shownCount.text = count() } }
        if (s.total > s.rows.size) {
            button(str(R.string.explore_more, s.total - s.rows.size), style = ButtonStyle.OUTLINED) { limit += PAGE; load(quietly = true) }
        }
    }

    private fun Blocks.programme(row: Row, s: Shown, onSaveChange: () -> Unit) = card(radius = 18, padding = 16, innerGap = 8) {
        val p = row.programme
        chips(listOfNotNull(
            row.status?.let { statusChip(it) },
            row.cannotCheck?.let { ChipSpec(str(it), Tone.BG, semibold = true, sizeSp = 12f, padH = 9, padV = 5) },
            activity.shortDate(row.saved.savedAt)?.let { ChipSpec(say(R.string.saved_saved_on, "date" to it), Tone.WHITE, sizeSp = 12f, padH = 2, padV = 5, textColor = R.color.muted) },
        ))
        if (p == null) {
            text(str(if (row.unread) R.string.catalogue_error_body else R.string.saved_gone), 16f, R.font.outfit_semibold, R.color.muted)
        } else {
            text(s.tr(p.name), 17f, R.font.outfit_semibold)
            intro(activity.programmeMeta(p, s.reference), 13f, top = 4)
        }
        val save = saveButton(row.saved.programmeId, row.on) { row.on = it; onSaveChange() }
        if (p != null) buttonPair(save, button(R.string.saved_view, R.drawable.ic_arrow_right, iconAtEnd = true) { openProgramme(p.id) })
    }

    private fun Blocks.empty() {
        card(radius = 18, padding = 18, innerGap = 8) {
            text(str(R.string.saved_empty_title), 18f, R.font.outfit_semibold)
            intro(R.string.saved_empty_body, 14f)
        }
        button(R.string.tools_my_recommendations, R.drawable.ic_sparkle) { openOnce(RecommendationsActivity::class.java) }
        button(R.string.saved_explore, R.drawable.ic_action_compass, style = ButtonStyle.OUTLINED, top = 10) { openOnce(ExploreActivity::class.java) }
    }
}
