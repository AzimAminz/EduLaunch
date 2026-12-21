package my.utem.ftmk.edulaunch.discover

import android.os.Bundle
import android.text.InputFilter
import android.text.InputType
import android.view.Gravity
import android.widget.ImageView
import android.widget.LinearLayout
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.ActivityAttempt
import my.utem.ftmk.edulaunch.data.ActivityDetail
import my.utem.ftmk.edulaunch.data.ActivitySummary
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.TOO_MANY_ACTIVITIES
import my.utem.ftmk.edulaunch.explore.Load
import my.utem.ftmk.edulaunch.explore.RecommendationsActivity
import my.utem.ftmk.edulaunch.explore.english
import my.utem.ftmk.edulaunch.explore.loadInto
import my.utem.ftmk.edulaunch.explore.openField
import my.utem.ftmk.edulaunch.explore.optional
import my.utem.ftmk.edulaunch.explore.ready
import my.utem.ftmk.edulaunch.explore.waiting
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.system.SessionExpiredActivity
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.enableWhen
import my.utem.ftmk.edulaunch.ui.openOnce

// "Aktiviti penerokaan" as the website runs it: short tasks from a field, answered one question at a time; the score
// is only for the student. What counts is how much they enjoyed it (1 to 5), which slightly adjusts the interest
// match of that field in their recommendations.

private const val EXTRA_ACTIVITY = "activityId"
private const val EXTRA_RIGHT = "right"

/** The design's picture and colour for each kind of activity. */
private fun look(type: String): Pair<Int, Tone> = when (type) {
    "creative" -> R.drawable.world_design to Tone.YELLOW
    "scenario" -> R.drawable.rimau_cheer to Tone.MINT
    "hands_on" -> R.drawable.rimau_laptop to Tone.BLUE
    else -> R.drawable.world_technology to Tone.BLUE
}

private fun typeName(type: String) = when (type) {
    "puzzle" -> R.string.activities_types_puzzle
    "hands_on" -> R.string.activities_types_hands_on
    "simulation" -> R.string.activities_types_simulation
    "scenario" -> R.string.activities_types_scenario
    "creative" -> R.string.activities_types_creative
    else -> null
}

/** M17 / Guided field discovery: every activity in the catalogue, the ones already done marked with their rating. */
class FieldDiscoveryActivity : BlockActivity(activeTab = null) {
    private class Shown(val activities: List<ActivitySummary>, val done: Map<String, ActivityAttempt>)

    private var state: Load<Shown> = Load.Loading

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    override fun onRestart() {
        super.onRestart()
        load(quietly = true) // a rating may have been saved
    }

    private fun load(quietly: Boolean = false) = loadInto({
        val attempts = optional { ProfileApi.activityAttempts() }
        val activities = CatalogueApi.activities()
        Shown(activities, attempts.await().orEmpty().associateBy { it.activityId })
    }, quietly) { state = it; rebuild() }

    override fun Blocks.build() {
        eyebrow(R.string.field_eyebrow)
        title(R.string.activities_title)
        intro(R.string.activities_intro)
        if (waiting(state, R.string.activities_loading, R.string.activities_unavailable) { load() }) return
        val s = state.ready ?: return
        if (s.activities.isEmpty()) {
            card(radius = 18, padding = 18) { intro(R.string.activities_empty, 15f) }
            return
        }
        s.activities.forEach { a -> activityCard(a, s.done[a.id]) }
    }

    private fun Blocks.activityCard(a: ActivitySummary, attempt: ActivityAttempt?) {
        val english = activity.english
        val (picture, tone) = look(a.type)
        val open = { openOnce(ExperienceActivity::class.java) { putExtra(EXTRA_ACTIVITY, a.id) } }
        val box = card(tone, radius = 22, padding = 18, onClick = open) {
            val texts = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
            Blocks(activity, texts, 8).apply {
                chips(listOfNotNull(
                    typeName(a.type)?.let { ChipSpec(str(it), Tone.WHITE, semibold = true, sizeSp = 12f, padH = 9, padV = 4) },
                    a.minutes?.let { ChipSpec(say(R.string.activities_minutes, "n" to it), Tone.WHITE, sizeSp = 12f, padH = 9, padV = 4) },
                    attempt?.let { ChipSpec(str(R.string.activities_done), Tone.MINT_CHIP, semibold = true, sizeSp = 12f, padH = 9, padV = 4, textColor = R.color.green) },
                ), top = 0)
                text(a.title(english), 18f, R.font.outfit_semibold)
                text(say(R.string.activities_field, "field" to a.field(english)), 13f, color = R.color.muted, top = 2)
                a.summary(english)?.let { intro(it, 14f) }
            }
            add(LinearLayout(activity).apply {
                gravity = Gravity.CENTER_VERTICAL
                addView(texts, LinearLayout.LayoutParams(0, -2, 1f))
                addView(ImageView(activity).apply {
                    setImageResource(picture)
                    importantForAccessibility = android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO
                }, LinearLayout.LayoutParams(dp(92), dp(92)))
            }, 0)
            attempt?.rating?.let { text(say(R.string.activities_your_rating, "rating" to it), 13f, R.font.outfit_medium) }
            button(if (attempt != null) R.string.activities_again else R.string.activities_start, R.drawable.ic_arrow_right, iconAtEnd = true,
                style = if (attempt != null) ButtonStyle.OUTLINED else ButtonStyle.PRIMARY, radius = 14) { open() }
        }
        box.contentDescription = a.title(english)
    }
}

/** M18 / Hands-on, M18b / Creative, M18c / Community exploration: an activity, one question at a time. */
class ExperienceActivity : BlockActivity(activeTab = null, showTabs = false) {
    private var state: Load<ActivityDetail> = Load.Loading
    private var index = 0
    private var choice: Int? = null
    private var checked = false
    private var right = 0

    private val activityId get() = intent.getStringExtra(EXTRA_ACTIVITY).orEmpty()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    private fun load() = loadInto({ CatalogueApi.activity(activityId) }) { state = it; rebuild() }

    override fun Blocks.build() {
        if (waiting(state, R.string.activities_loading, R.string.activities_unavailable) { load() }) return
        val a = state.ready ?: return
        val english = activity.english
        val step = a.steps.getOrNull(index) ?: return
        val isLast = index == a.steps.lastIndex
        eyebrow(R.string.exp_eyebrow).text = listOfNotNull(
            typeName(a.summary.type)?.let(::str),
            a.summary.minutes?.let { say(R.string.activities_minutes, "n" to it) },
            say(R.string.activities_steps, "n" to a.steps.size),
        ).joinToString(" · ").uppercase()
        title(a.summary.title(english), 26f)
        text(say(R.string.activities_field, "field" to a.summary.field(english)), 13f, color = R.color.muted, top = 4)
        if (index == 0 && !checked) intro(a.intro.pick(english), 15f)
        progress((index + if (checked) 1f else 0.5f) / a.steps.size)
        text(say(R.string.activities_progress, "step" to index + 1, "total" to a.steps.size), 13f, R.font.outfit_semibold, R.color.muted)
        card(Tone.NAVY, radius = 22, padding = 18, innerGap = 10) {
            text(step.prompt.pick(english), 17f, R.font.outfit_semibold, R.color.white)
            step.options.forEachIndexed { i, option ->
                val tone = when {
                    !checked -> if (choice == i) Tone.YELLOW else Tone.WHITE
                    i == step.answer -> Tone.MINT
                    i == choice -> Tone.RED_SOFT
                    else -> Tone.BG
                }
                val row = textView(option.pick(english), 15f, R.font.outfit_medium).apply {
                    background = rounded(tone, 12, if (choice == i && !checked) Tone.NAVY else null, 2)
                    setPadding(dp(14), dp(13), dp(14), dp(13))
                    minHeight = dp(48)
                    isSelected = choice == i
                    if (checked && i != step.answer && i != choice) alpha = 0.7f
                }
                if (!checked) clickable(row) { choice = i; rebuild() }
                add(row)
            }
        }
        if (checked) {
            val correct = choice == step.answer
            card(if (correct) Tone.MINT_SOFT else Tone.CREAM, radius = 14, padding = 14, innerGap = 4) {
                text(if (correct) str(R.string.activities_correct) else say(R.string.activities_not_quite, "answer" to step.options.getOrNull(step.answer)?.pick(english).orEmpty()),
                    15f, R.font.outfit_semibold)
                intro(step.explain.pick(english), 14f)
            }
            button(if (isLast) R.string.activities_finish else R.string.activities_next, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.YELLOW, radius = 16) {
                if (isLast) {
                    openOnce(ReflectionActivity::class.java) { putExtra(EXTRA_ACTIVITY, activityId); putExtra(EXTRA_RIGHT, right) }
                    finish()
                } else {
                    index++; choice = null; checked = false; rebuild()
                    (blocks.column.parent as? android.widget.ScrollView)?.scrollTo(0, 0)
                }
            }
        } else {
            button(R.string.activities_check, R.drawable.ic_action_check, radius = 16) {
                checked = true
                if (choice == step.answer) right++
                rebuild()
            }.enableWhen(choice != null)
        }
        button(R.string.activities_back, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.PLAIN, radius = 16) { openOnce(FieldDiscoveryActivity::class.java) }
    }
}

/** M / Bagaimana pengalaman tadi?: the score, then how much the student enjoyed it (saved), then where to go next. */
class ReflectionActivity : BlockActivity(activeTab = null) {
    private class Shown(val activity: ActivityDetail, val attempt: ActivityAttempt?, val hasInterestResult: Boolean)

    private var state: Load<Shown> = Load.Loading
    private var rating: Int? = null
    private var reflection = ""
    private var saving = false
    private var saved = false
    private var error: Int? = null

    private val activityId get() = intent.getStringExtra(EXTRA_ACTIVITY).orEmpty()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    private fun load() = loadInto({
        val attempts = optional { ProfileApi.activityAttempts() }
        val interest = optional { ProfileApi.interests() }
        val detail = CatalogueApi.activity(activityId)
        Shown(detail, attempts.await()?.find { it.activityId == activityId }, interest.await()?.done == true)
    }) { loaded ->
        state = loaded
        loaded.ready?.attempt?.let { a -> if (rating == null) rating = a.rating; if (reflection.isEmpty()) reflection = a.reflection.orEmpty() }
        rebuild()
    }

    override fun Blocks.build() {
        eyebrow(R.string.reflect_eyebrow)
        title(R.string.reflect_title)
        if (waiting(state, R.string.activities_loading, R.string.activities_unavailable) { load() }) return
        val s = state.ready ?: return
        val english = activity.english
        val total = s.activity.steps.size
        card(radius = 18, padding = 16, innerGap = 6) {
            text(say(R.string.activities_score, "right" to intent.getIntExtra(EXTRA_RIGHT, 0), "total" to total), 18f, R.font.outfit_semibold)
            intro(s.activity.outro.pick(english), 15f)
            text(str(R.string.activities_score_note), 13f, color = R.color.muted)
        }
        illustration(R.drawable.rimau_artist)
        text(str(R.string.activities_rate_title), 19f, R.font.outfit_semibold)
        intro(R.string.activities_rate_hint, 13f, top = 4)
        val scale = listOf(R.string.activities_rating_1, R.string.activities_rating_2, R.string.activities_rating_3, R.string.activities_rating_4, R.string.activities_rating_5)
        val boxes = (1..5).map { n ->
            val on = rating == n
            textView("$n", 20f, R.font.outfit_bold, if (on) R.color.white else R.color.navy).apply {
                gravity = Gravity.CENTER
                background = rounded(if (on) Tone.NAVY else Tone.WHITE, 12, if (on) null else Tone.LINE)
                minHeight = dp(52)
                isSelected = on
                contentDescription = "$n · ${str(scale[n - 1])}"
                if (!saved) clickable(this) { rating = n; error = null; rebuild() }
            }
        }
        row(*boxes.toTypedArray(), spacing = 6)
        rating?.let { text(str(scale[it - 1]), 14f, R.font.outfit_medium, R.color.muted, top = 6) }
        val note = textField(R.string.activities_reflection, reflection, inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
        note.filters = arrayOf(InputFilter.LengthFilter(500))
        note.minLines = 3
        note.gravity = Gravity.TOP or Gravity.START
        note.isEnabled = !saved
        note.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(e: android.text.Editable?) { reflection = e?.toString().orEmpty() }
        })
        text(str(R.string.activities_reflection_hint), 12f, color = R.color.muted, top = 4)
        error?.let { text(str(it), 14f, R.font.outfit_semibold, R.color.red_dark) }
        if (saved) {
            text(str(R.string.activities_saved), 14f, R.font.outfit_semibold, R.color.green)
            next(s)
        } else {
            button(if (saving) R.string.activities_saving else R.string.activities_save, R.drawable.ic_action_check, radius = 16) { save() }.enableWhen(!saving)
            button(R.string.reflect_other_activity, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 16) { openOnce(FieldDiscoveryActivity::class.java) }
        }
    }

    /** After saving: programmes in the field, and recommendations (or the interest test first, without a result). */
    private fun Blocks.next(s: Shown) = card(Tone.BLUE, radius = 18, padding = 16, innerGap = 8) {
        text(str(R.string.activities_next_title), 17f, R.font.outfit_semibold)
        if (!s.hasInterestResult) intro(R.string.activities_no_interest, 14f)
        button(R.string.activities_explore_field, R.drawable.ic_action_compass, radius = 14) { openField(s.activity.summary.fieldId) }
        if (s.hasInterestResult) button(R.string.activities_see_recommendations, R.drawable.ic_sparkle, style = ButtonStyle.OUTLINED, radius = 14) { openOnce(RecommendationsActivity::class.java) }
        else button(R.string.activities_interest_test, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 14) { openOnce(QuizActivity::class.java) }
        button(R.string.reflect_other_activity, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.PLAIN, radius = 14) { openOnce(FieldDiscoveryActivity::class.java) }
    }

    private fun save() {
        val chosen = rating ?: run { error = R.string.activities_errors_rating; rebuild(); return }
        saving = true; error = null; rebuild()
        lifecycleScope.launch {
            try {
                ProfileApi.finishActivity(activityId, chosen, reflection)
                saved = true
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val api = e as? ApiException
                if (api?.status == 401) openOnce(SessionExpiredActivity::class.java)
                error = if (api?.code == TOO_MANY_ACTIVITIES) R.string.activities_errors_limit else R.string.activities_errors_generic
            }
            saving = false
            rebuild()
        }
    }
}

