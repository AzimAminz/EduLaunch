package my.utem.ftmk.edulaunch.discover

import android.os.Bundle
import android.view.Gravity
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.Toast
import androidx.lifecycle.lifecycleScope
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.ANSWER_MAX
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.InterestResult
import my.utem.ftmk.edulaunch.data.InterestTest
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.explore.ExploreActivity
import my.utem.ftmk.edulaunch.explore.Load
import my.utem.ftmk.edulaunch.explore.english
import my.utem.ftmk.edulaunch.explore.loadInto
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
import my.utem.ftmk.edulaunch.ui.shortDate

// Figma section "6 · Kenali diri", working as the website's "Penilaian minat" does: the O*NET Mini Interest Profiler
// (30 activities, each answered from "strongly dislike" to "strongly like"), saved answer by answer so another device
// carries on in place; the profile service works the result out (the three strongest of the six Holland types), and
// that result feeds the programme recommendations.

/** Opens the test again over an earlier result (the result stays until the new one is worked out). */
const val EXTRA_RETAKE = "retake"
private const val EXTRA_FRESH = "fresh"

/** M04 / Psychometric question and M04b (an answer picked): one activity at a time. */
class QuizActivity : BlockActivity(activeTab = null, gap = 12, showTabs = false) {
    private enum class Save { IDLE, SAVING, SAVED, ERROR }

    private var state: Load<InterestTest> = Load.Loading
    private val answers = mutableMapOf<String, Int>()
    private var flags = listOf<String>()
    private var current = 0
    private var started = false
    private var review = false
    /** The "How it works" page: before the first question, or opened again from a question. */
    private var howTo = false
    private var save = Save.IDLE

    /** Saves run one after another, so the last one written is the last one made. */
    private var lastSave: Job? = null
    private var advance: Job? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    private fun load() = loadInto({ ProfileApi.interestTest() }) { loaded ->
        state = loaded
        val test = loaded.ready
        if (test != null) {
            if (test.result != null && !intent.getBooleanExtra(EXTRA_RETAKE, false)) {
                openOnce(InterestResultActivity::class.java); finish(); return@loadInto
            }
            answers.clear(); answers.putAll(test.answers)
            flags = test.flags
            current = test.current.coerceIn(0, (test.questions.size - 1).coerceAtLeast(0))
            started = answers.isNotEmpty()
        }
        rebuild()
    }

    override fun Blocks.build() {
        if (waiting(state, R.string.interest_loading, R.string.interest_load_error) { load() }) return
        val test = state.ready ?: return
        if (test.questions.isEmpty()) {
            card(Tone.CREAM, radius = 16, padding = 16) { intro(R.string.interest_unavailable, 14f) }
            return
        }
        when {
            howTo -> howTo(test)
            !started -> start(test)
            review -> review(test)
            else -> question(test)
        }
    }

    /** "Interest Quest": what it is, before the first answer. */
    private fun Blocks.start(test: InterestTest) {
        eyebrow(R.string.quiz_eyebrow)
        title(R.string.interest_game_title)
        intro(R.string.interest_game_start_line)
        picture(R.drawable.rimau_detective, 120)
        chips(listOf(R.string.interest_game_facts_1, R.string.interest_game_facts_2, R.string.interest_game_facts_3).map {
            ChipSpec(if (it == R.string.interest_game_facts_1) str(it).replace("30", test.questions.size.toString()) else str(it), Tone.BLUE, semibold = true, sizeSp = 12f)
        })
        button(R.string.interest_game_start, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16, top = 20) { howTo = true; rebuild() }
        source()
    }

    /** How to answer, before question 1 (and again from the link on a question). */
    private fun Blocks.howTo(test: InterestTest) {
        eyebrow(R.string.quiz_howto_eyebrow)
        title(R.string.quiz_howto_title, 26f)
        card(radius = 18, padding = 16, innerGap = 10) {
            listOf(
                say(R.string.quiz_howto_1, "count" to test.questions.size),
                str(R.string.quiz_howto_2), str(R.string.quiz_howto_3), str(R.string.quiz_howto_4),
                str(R.string.quiz_howto_5), str(R.string.quiz_howto_6),
            ).forEachIndexed { i, line -> marked("${i + 1}.", line, R.color.navy, 15f, top = if (i == 0) 0 else 10) }
        }
        if (started) {
            button(R.string.quiz_howto_back, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16, top = 16) { howTo = false; rebuild() }
        } else {
            button(R.string.quiz_howto_ready, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16, top = 16) { howTo = false; started = true; rebuild() }
        }
    }

    private fun Blocks.question(test: InterestTest) {
        val total = test.questions.size
        val question = test.questions[current]
        val answered = test.questions.count { it.id in answers }
        chips(listOf(ChipSpec(say(R.string.interest_game_answered, "count" to answered, "total" to total), Tone.BLUE, semibold = true, sizeSp = 12f)))
        progress(answered.toFloat() / total)
        // "Question 5" with a small flag beside it, to mark the question to check again.
        val flagged = question.id in flags
        val number = textView(say(R.string.interest_game_question, "n" to current + 1), 12f, R.font.outfit_semibold, R.color.muted)
        val flag = textView(str(if (flagged) R.string.interest_game_flagged else R.string.interest_game_flag), 13f, R.font.outfit_semibold, R.color.navy).apply {
            setCompoundDrawablesRelativeWithIntrinsicBounds(if (flagged) R.drawable.ic_action_bookmark_filled else R.drawable.ic_action_bookmark, 0, 0, 0)
            compoundDrawablePadding = dp(6)
            gravity = Gravity.CENTER_VERTICAL
            minHeight = dp(44)
            setPadding(dp(8), 0, 0, 0)
            isSelected = flagged
        }
        clickable(flag) {
            flags = if (flagged) flags - question.id else flags + question.id
            persist(null)
            rebuild()
        }
        add(LinearLayout(activity).apply {
            gravity = Gravity.CENTER_VERTICAL
            addView(number, LinearLayout.LayoutParams(0, -2, 1f))
            addView(flag)
        })
        title(question.label(activity.english), 26f)
        intro(R.string.interest_game_prompt)
        picture(R.drawable.rimau_detective, 75)
        val scale = listOf(R.string.interest_game_scale_5, R.string.interest_game_scale_4, R.string.interest_game_scale_3, R.string.interest_game_scale_2, R.string.interest_game_scale_1)
        // Strongest liking first, as the design lists the answers; the value saved is the service's 0–4.
        scale.forEachIndexed { i, label ->
            val value = ANSWER_MAX - i
            val picked = answers[question.id] == value
            button(label, style = ButtonStyle.PLAIN, radius = 16) { choose(test, value) }.apply {
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
                setPadding(dp(16), 0, dp(16), 0)
                isSelected = picked
                if (picked) {
                    backgroundTintList = android.content.res.ColorStateList.valueOf(getColor(R.color.yellow))
                    strokeWidth = dp(2)
                    setStrokeColorResource(R.color.navy)
                }
            }
        }
        val back = button(R.string.interest_game_back, style = ButtonStyle.OUTLINED, radius = 14) { goTo(current - 1) }.apply { enableWhen(current > 0) }
        // Picking an answer only marks it; "Skip" turns into "Next" once there is one.
        val hasAnswer = question.id in answers
        val skip = button(if (hasAnswer) R.string.quiz_next else R.string.interest_game_skip,
            if (hasAnswer) R.drawable.ic_arrow_right else null, iconAtEnd = true,
            style = if (hasAnswer) ButtonStyle.PRIMARY else ButtonStyle.OUTLINED, radius = 14) {
            if (current < total - 1) goTo(current + 1) else { review = true; rebuild(); scrollTop() }
        }
        row(back, skip)
        // Until every question has an answer this only opens the list of questions; then it is "Submit".
        button(if (answered == total) R.string.interest_game_review else R.string.quiz_question_list, R.drawable.ic_arrow_right, iconAtEnd = true,
            style = ButtonStyle.PLAIN, radius = 14, top = 6) { review = true; rebuild(); scrollTop() }
        text("ⓘ  " + str(R.string.quiz_howto_link), 14f, R.font.outfit_semibold, R.color.muted, top = 4).also {
            it.minHeight = dp(44); it.gravity = Gravity.CENTER
            clickable(it) { howTo = true; rebuild() }
        }
        saveLine()
    }

    /** Every question at a glance: the empty and flagged ones open with a tap, then "See my result". */
    private fun Blocks.review(test: InterestTest) {
        val total = test.questions.size
        val answered = test.questions.count { it.id in answers }
        val done = answered == total
        eyebrow(R.string.quiz_eyebrow)
        title(if (done) R.string.interest_game_review_done else R.string.interest_game_review_open, 26f)
        intro(say(R.string.interest_game_answered, "count" to answered, "total" to total))
        progress(answered.toFloat() / total)
        val open = test.questions.withIndex().filter { (_, q) -> q.id !in answers || q.id in flags }
        if (open.isNotEmpty()) card(radius = 18, padding = 14, innerGap = 6) {
            text(str(R.string.interest_game_map_title), 16f, R.font.outfit_semibold)
            open.forEach { (i, q) ->
                val label = say(R.string.interest_game_question, "n" to i + 1) + " · " +
                    str(if (q.id in answers) R.string.interest_game_flagged else R.string.interest_game_open)
                button(label, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.PLAIN, radius = 12, top = 0) { review = false; goTo(i, force = true) }
                    .apply { gravity = Gravity.START or Gravity.CENTER_VERTICAL }
            }
        }
        button(R.string.interest_game_finish, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.YELLOW, radius = 16, top = 18) { finishTest() }
            .enableWhen(done)
        if (!done) intro(R.string.interest_game_incomplete, 13f)
        button(R.string.interest_game_review_back, style = ButtonStyle.OUTLINED, radius = 16) { review = false; rebuild() }
        saveLine()
    }

    private fun Blocks.saveLine() {
        val text = when (save) {
            Save.IDLE -> return
            Save.SAVING -> R.string.interest_game_saving
            Save.SAVED -> R.string.interest_game_saved
            Save.ERROR -> R.string.interest_game_save_error
        }
        text(str(text), 12f, color = if (save == Save.ERROR) R.color.red else R.color.muted)
    }

    private fun Blocks.source() = text(str(R.string.interest_source_short), 11f, color = R.color.muted, top = 24)

    private fun choose(test: InterestTest, value: Int) {
        val question = test.questions[current]
        answers[question.id] = value
        persist(question.id to value)
        rebuild()
    }

    private fun goTo(index: Int, force: Boolean = false) {
        val test = state.ready ?: return
        if (index !in test.questions.indices || (index == current && !force)) return
        advance?.cancel()
        current = index
        persist(null)
        rebuild()
        scrollTop()
    }

    private fun scrollTop() = (blocks.column.parent as? android.widget.ScrollView)?.scrollTo(0, 0)

    /** Saves an answer (if any) and where the student is now, after the saves before it. */
    private fun persist(answer: Pair<String, Int>?) {
        val previous = lastSave
        val at = current
        val flagged = flags
        save = Save.SAVING
        lastSave = lifecycleScope.launch {
            previous?.join()
            save = try {
                ProfileApi.saveInterest(answer, at, flagged)
                Save.SAVED
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if ((e as? ApiException)?.status == 401) openOnce(SessionExpiredActivity::class.java)
                Save.ERROR
            }
            if (advance?.isActive != true) rebuild()
        }
    }

    private fun finishTest() {
        lifecycleScope.launch {
            lastSave?.join()
            openOnce(DiscoveringActivity::class.java)
            finish()
        }
    }
}

/** M05 / Discovering results, then M05b / Loading · reveal: the result is worked out by the profile service. */
class DiscoveringActivity : BlockActivity(activeTab = null, showTabs = false) {
    private var revealed = false
    private var failed: Boolean? = null // null while working; true after a failure

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        submit()
    }

    private fun submit() {
        failed = null; revealed = false; rebuild()
        lifecycleScope.launch {
            val started = System.currentTimeMillis()
            try {
                ProfileApi.submitInterestTest()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                when ((e as? ApiException)?.status) {
                    401 -> openOnce(SessionExpiredActivity::class.java)
                    422 -> {
                        // Some answers are still empty: back to the test.
                        Toast.makeText(this@DiscoveringActivity, R.string.interest_game_incomplete, Toast.LENGTH_LONG).show()
                        openOnce(QuizActivity::class.java) { putExtra(EXTRA_RETAKE, true) }
                        finish()
                        return@launch
                    }
                }
                failed = true; rebuild(); return@launch
            }
            // The design's short reveal, but never longer than it needs.
            delay((1200 - (System.currentTimeMillis() - started)).coerceAtLeast(0))
            revealed = true; rebuild()
            delay(900)
            openOnce(InterestResultActivity::class.java) { putExtra(EXTRA_FRESH, true) }
            finish()
        }
    }

    override fun Blocks.build() {
        eyebrow(R.string.discover_eyebrow)
        title(R.string.discover_title)
        intro(R.string.discover_intro)
        picture(if (revealed) R.drawable.rimau_scientist else R.drawable.rimau_detective, 280)
        if (failed == true) {
            card(Tone.CREAM, radius = 16, padding = 16) { intro(R.string.interest_game_save_error, 14f) }
            button(R.string.catalogue_retry, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { submit() }
            return
        }
        progress(if (revealed) 1f else 0.7f)
        text(str(R.string.discover_note), 14f, color = R.color.muted)
    }
}

/** M06 / Interest result: the three-letter code, what each type means, all six scores, and where to go next. */
class InterestResultActivity : BlockActivity(activeTab = null, gap = 12) {
    private var state: Load<InterestTest> = Load.Loading

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    private fun load() = loadInto({ ProfileApi.interestTest() }) { state = it; rebuild() }

    override fun Blocks.build() {
        if (waiting(state, R.string.interest_loading, R.string.interest_load_error) { load() }) return
        val test = state.ready ?: return
        val result = test.result ?: run {
            eyebrow(R.string.result_eyebrow)
            title(R.string.interest_title)
            intro(R.string.home_next_title)
            button(R.string.interest_game_start, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { openOnce(QuizActivity::class.java); finish() }
            return
        }
        val fresh = intent.getBooleanExtra(EXTRA_FRESH, false)
        val takenOn = activity.shortDate(result.completedAt)
        if (test.answeredSinceResult > 0) {
            linkBanner(R.drawable.ic_refresh, str(R.string.interest_result_retaking_title),
                say(R.string.interest_result_retaking_body, "count" to test.answeredSinceResult, "total" to test.questions.size) + " " + str(R.string.interest_result_retaking_action) + " →",
                Tone.CREAM) { openOnce(QuizActivity::class.java) { putExtra(EXTRA_RETAKE, true) } }
        }
        headline(result, fresh, takenOn)
        result.top.forEachIndexed { i, type -> typeCard(type, i == 0) }
        allSix(result)
        button(R.string.interest_result_explore, R.drawable.ic_action_compass, radius = 16, top = 18) { openOnce(ExploreActivity::class.java) }
        button(R.string.result_try, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 16) { openOnce(FieldDiscoveryActivity::class.java) }
        button(R.string.interest_result_retake, R.drawable.ic_refresh, style = ButtonStyle.PLAIN, radius = 16) { confirmRetake(takenOn) }
        text(str(R.string.interest_source_short), 11f, color = R.color.muted, top = 16)
    }

    /** The navy headline: "Quest complete!" or "Your interest code", the three letters, and where they point. */
    private fun Blocks.headline(result: InterestResult, fresh: Boolean, takenOn: String?) = card(Tone.NAVY, radius = 18, padding = 18, innerGap = 10) {
        add(LinearLayout(activity).apply {
            gravity = Gravity.CENTER_VERTICAL
            addView(ImageView(activity).apply {
                setImageResource(if (fresh) R.drawable.rimau_cheer else R.drawable.rimau_scientist)
                importantForAccessibility = android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }, LinearLayout.LayoutParams(dp(64), dp(64)))
            addView(textView(str(if (fresh) R.string.interest_result_quest_done else R.string.interest_result_code_label).uppercase(), 18f, R.font.outfit_bold, R.color.yellow),
                LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(10) })
        }, 0)
        val letters = LinearLayout(activity)
        result.top.forEachIndexed { i, type ->
            letters.addView(textView(type.toString(), 34f, R.font.outfit_bold, if (i == 0) R.color.navy else R.color.white).apply {
                gravity = Gravity.CENTER
                background = rounded(if (i == 0) Tone.YELLOW else Tone.BLUE, 6).apply { if (i > 0) setColor(0xFF2F5BD3.toInt()) }
            }, LinearLayout.LayoutParams(dp(64), dp(64)).apply { if (i > 0) marginStart = dp(8) })
        }
        letters.contentDescription = result.code
        add(letters)
        val names = result.top.map { str(typeName(it)) }
        text(say(R.string.interest_result_headline, "a" to names.getOrElse(0) { "" }, "b" to names.getOrElse(1) { "" }, "c" to names.getOrElse(2) { "" }),
            20f, R.font.outfit_semibold, R.color.white)
        takenOn?.let { text(say(R.string.interest_result_completed_on, "date" to it), 13f, color = R.color.faded) }
    }

    private fun Blocks.typeCard(type: Char, first: Boolean) = card(radius = 18, padding = 16, innerGap = 8) {
        val letter = textView(type.toString(), 22f, R.font.outfit_bold).apply {
            gravity = Gravity.CENTER
            background = rounded(if (first) Tone.YELLOW else Tone.BLUE, 6)
        }
        val names = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        names.addView(textView(str(typeName(type)), 17f, R.font.outfit_semibold))
        names.addView(textView(str(typeText(type, TypeText.TAGLINE)), 13f, color = R.color.muted))
        add(LinearLayout(activity).apply {
            gravity = Gravity.CENTER_VERTICAL
            addView(letter, LinearLayout.LayoutParams(dp(44), dp(44)))
            addView(names, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(12) })
        }, 0)
        chips(typeFields(type).map { ChipSpec(str(it), Tone.BG, sizeSp = 13f) })
        intro(typeText(type, TypeText.BODY), 14f)
    }

    /** All six as bars out of 20, highest first; the three of the code in navy. */
    private fun Blocks.allSix(result: InterestResult) = card(radius = 18, padding = 16, innerGap = 6) {
        text(str(R.string.interest_result_all_title), 17f, R.font.outfit_semibold)
        result.ordered.forEach { type ->
            val score = result.scores[type] ?: 0
            inline(textView(str(typeName(type)), 14f, R.font.outfit_semibold), textView("$score / 20", 14f, color = R.color.muted), top = 6)
            progress(score / 20f, if (type in result.top) Tone.NAVY else Tone.MUTED, top = 2)
        }
        text(str(R.string.interest_result_note), 13f, color = R.color.muted, top = 10)
    }

    private fun confirmRetake(takenOn: String?) {
        MaterialAlertDialogBuilder(this)
            .setTitle(R.string.interest_result_retake_title)
            .setMessage(takenOn?.let { say(R.string.interest_result_retake_body, "date" to it) } ?: getString(R.string.interest_result_retake_body_no_date))
            .setNegativeButton(R.string.interest_result_retake_cancel, null)
            .setPositiveButton(R.string.interest_result_retake_confirm) { _, _ ->
                lifecycleScope.launch {
                    try {
                        ProfileApi.restartInterestTest()
                        openOnce(QuizActivity::class.java) { putExtra(EXTRA_RETAKE, true) }
                        finish()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        if ((e as? ApiException)?.status == 401) openOnce(SessionExpiredActivity::class.java)
                        else Toast.makeText(this@InterestResultActivity, R.string.interest_game_save_error, Toast.LENGTH_SHORT).show()
                    }
                }
            }
            .show()
    }

    private fun say(id: Int, vararg values: Pair<String, Any?>) = blocks.say(id, *values)
}

private enum class TypeText { TAGLINE, BODY }

private fun typeName(type: Char) = when (type) {
    'R' -> R.string.riasec_r
    'I' -> R.string.riasec_i
    'A' -> R.string.riasec_a
    'S' -> R.string.riasec_s
    'E' -> R.string.riasec_e
    else -> R.string.riasec_c
}

private fun typeText(type: Char, what: TypeText) = when (type) {
    'R' -> if (what == TypeText.TAGLINE) R.string.interest_types_r_tagline else R.string.interest_types_r_body
    'I' -> if (what == TypeText.TAGLINE) R.string.interest_types_i_tagline else R.string.interest_types_i_body
    'A' -> if (what == TypeText.TAGLINE) R.string.interest_types_a_tagline else R.string.interest_types_a_body
    'S' -> if (what == TypeText.TAGLINE) R.string.interest_types_s_tagline else R.string.interest_types_s_body
    'E' -> if (what == TypeText.TAGLINE) R.string.interest_types_e_tagline else R.string.interest_types_e_body
    else -> if (what == TypeText.TAGLINE) R.string.interest_types_c_tagline else R.string.interest_types_c_body
}

private fun typeFields(type: Char) = when (type) {
    'R' -> listOf(R.string.interest_types_r_fields_1, R.string.interest_types_r_fields_2, R.string.interest_types_r_fields_3, R.string.interest_types_r_fields_4, R.string.interest_types_r_fields_5)
    'I' -> listOf(R.string.interest_types_i_fields_1, R.string.interest_types_i_fields_2, R.string.interest_types_i_fields_3, R.string.interest_types_i_fields_4, R.string.interest_types_i_fields_5)
    'A' -> listOf(R.string.interest_types_a_fields_1, R.string.interest_types_a_fields_2, R.string.interest_types_a_fields_3, R.string.interest_types_a_fields_4, R.string.interest_types_a_fields_5)
    'S' -> listOf(R.string.interest_types_s_fields_1, R.string.interest_types_s_fields_2, R.string.interest_types_s_fields_3, R.string.interest_types_s_fields_4, R.string.interest_types_s_fields_5)
    'E' -> listOf(R.string.interest_types_e_fields_1, R.string.interest_types_e_fields_2, R.string.interest_types_e_fields_3, R.string.interest_types_e_fields_4, R.string.interest_types_e_fields_5)
    else -> listOf(R.string.interest_types_c_fields_1, R.string.interest_types_c_fields_2, R.string.interest_types_c_fields_3, R.string.interest_types_c_fields_4, R.string.interest_types_c_fields_5)
}

