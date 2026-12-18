package my.utem.ftmk.edulaunch.ai

import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.RelativeSizeSpan
import android.text.style.SuperscriptSpan
import android.view.Gravity
import android.view.KeyEvent
import android.view.inputmethod.EditorInfo
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.BuildConfig
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.AskApi
import my.utem.ftmk.edulaunch.data.AskReply
import my.utem.ftmk.edulaunch.data.AskSource
import my.utem.ftmk.edulaunch.discover.QuizActivity
import my.utem.ftmk.edulaunch.explore.RecommendationsActivity
import my.utem.ftmk.edulaunch.explore.english
import my.utem.ftmk.edulaunch.explore.openLink
import my.utem.ftmk.edulaunch.explore.openProgramme
import my.utem.ftmk.edulaunch.explore.openUniversity
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Tab
import my.utem.ftmk.edulaunch.merit.EligibilityActivity
import my.utem.ftmk.edulaunch.system.SessionExpiredActivity
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.enableWhen
import my.utem.ftmk.edulaunch.ui.openOnce

// Figma section "9 · Tanya AI bersumber", working as the website's "Tanya AI" does: a chat about programmes,
// requirements, institutions and careers, answered by a free model on EduLaunch's own server from published data
// only, with the sources under each answer. Nothing is stored; leaving the screen starts a new chat. Eligibility and
// "what suits me" are never judged by the AI: those replies point to the app's own checks.

/** Turns kept on screen. */
private const val KEEP = 20

/** M / Tanya dengan sumber. */
class AskAiActivity : BlockActivity(Tab.HOME, gap = 10) {
    private class Turn(val id: Int, val question: String, var reply: AskReply? = null)

    private val turns = mutableListOf<Turn>()
    private var draft = ""
    private var next = 1
    private val pending get() = turns.any { it.reply == null }

    override fun Blocks.build() {
        header()
        bubble(str(R.string.ask_ai_welcome), mine = false)
        text(str(R.string.ask_ai_beta_notice), 13f, color = R.color.navy).apply {
            gravity = Gravity.CENTER
            background = rounded(Tone.CREAM, 12)
            setPadding(dp(12), dp(8), dp(12), dp(8))
        }
        if (turns.isEmpty()) {
            chips(listOf(R.string.ask_ai_examples_1, R.string.ask_ai_examples_2, R.string.ask_ai_examples_3).map { q ->
                ChipSpec(str(q), Tone.WHITE, outlined = true, sizeSp = 14f, radius = 16, padH = 12, padV = 8, onClick = { ask(str(q)) })
            }, top = 14)
        }
        turns.forEach { turn ->
            bubble(turn.question, mine = true, top = 14)
            val reply = turn.reply
            if (reply == null) bubble(str(R.string.ask_ai_typing), mine = false, muted = true) else reply(reply, turn.id)
        }
        input()
    }

    /** The assistant's name, "Beta", what it does (or "typing…"), and "New chat". */
    private fun Blocks.header() = card(radius = 18, padding = 14, innerGap = 4) {
        val name = LinearLayout(activity).apply { gravity = Gravity.CENTER_VERTICAL }
        name.addView(textView(str(R.string.ask_ai_name), 17f, R.font.outfit_semibold))
        name.addView(textView(str(R.string.ask_ai_beta), 11f, R.font.outfit_semibold).apply {
            background = rounded(Tone.CREAM, 999)
            setPadding(dp(8), dp(2), dp(8), dp(2))
        }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(8) })
        add(name, 0)
        text(str(if (pending) R.string.ask_ai_typing else R.string.ask_ai_status), 13f, color = R.color.muted, top = 0)
        if (turns.isNotEmpty()) button(R.string.ask_ai_new_chat, R.drawable.ic_refresh, style = ButtonStyle.PLAIN, radius = 12, top = 4) { turns.clear(); rebuild() }
            .enableWhen(!pending)
    }

    private fun Blocks.bubble(text: CharSequence, mine: Boolean, muted: Boolean = false, top: Int = gap, content: (Blocks.() -> Unit)? = null) {
        val bubble = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            background = rounded(if (mine) Tone.NAVY else Tone.WHITE, 18)
            setPadding(dp(14), dp(10), dp(14), dp(10))
            addView(textView(text, 15f, color = if (mine) R.color.white else if (muted) R.color.muted else R.color.navy).apply {
                setLineSpacing(0f, 1.15f)
                setTextIsSelectable(!mine && !muted)
            })
        }
        content?.let { Blocks(activity, bubble, 6).it() }
        val line = LinearLayout(activity).apply { gravity = if (mine) Gravity.END else Gravity.START }
        line.addView(bubble, LinearLayout.LayoutParams(-2, -2).apply {
            if (mine) marginStart = dp(48) else marginEnd = dp(32)
        })
        add(line, top)
    }

    private fun Blocks.reply(r: AskReply, turn: Int) {
        val text: CharSequence = when (r.status) {
            "answered" -> cited(r.answer.orEmpty(), r.sources)
            "ungrounded", "no_sources" -> str(R.string.ask_ai_not_found)
            else -> replyText(r.status)
        }
        bubble(text, mine = false) {
            if (r.sources.isNotEmpty()) {
                add(android.view.View(activity).apply { setBackgroundColor(getColor(R.color.line)) }, 8).layoutParams.height = dp(1)
                text(str(R.string.ask_ai_sources), 12f, R.font.outfit_semibold, R.color.muted, top = 4)
                r.sources.forEachIndexed { i, s ->
                    val line = textView("${i + 1}. ${s.title}", 13f, R.font.outfit_medium, R.color.link).apply {
                        minHeight = dp(36)
                        gravity = Gravity.CENTER_VERTICAL
                        paintFlags = paintFlags or android.graphics.Paint.UNDERLINE_TEXT_FLAG
                    }
                    clickable(line) { openSource(s) }
                    add(line, 0)
                }
            }
            when (r.status) {
                "recommend" -> {
                    button(R.string.ask_ai_links_recommendations, R.drawable.ic_sparkle, radius = 12) { openOnce(RecommendationsActivity::class.java) }
                    button(R.string.ask_ai_links_interest, R.drawable.ic_arrow_right, iconAtEnd = true, style = ButtonStyle.OUTLINED, radius = 12) { openOnce(QuizActivity::class.java) }
                }
                "eligibility" -> button(R.string.tool_eligibility, R.drawable.ic_check_circle, radius = 12) { openOnce(EligibilityActivity::class.java) }
                "error" -> button(R.string.catalogue_retry, R.drawable.ic_refresh, style = ButtonStyle.OUTLINED, radius = 12) { retry(turn) }
            }
        }
    }

    /** "... [3] ..." with each citation as a small raised number, numbered 1, 2, 3 in the order the sources are shown. */
    private fun cited(answer: String, sources: List<AskSource>): CharSequence {
        val order = sources.mapIndexed { i, s -> s.n to i + 1 }.toMap()
        val out = SpannableStringBuilder()
        var last = 0
        Regex("\\[(\\d{1,2})]").findAll(answer).forEach { m ->
            out.append(answer, last, m.range.first)
            order[m.groupValues[1].toInt()]?.let { n ->
                val start = out.length
                out.append(n.toString())
                out.setSpan(SuperscriptSpan(), start, out.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                out.setSpan(RelativeSizeSpan(0.7f), start, out.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
            last = m.range.last + 1
        }
        out.append(answer, last, answer.length)
        return out
    }

    private fun replyText(status: String) = getString(when (status) {
        "greeting" -> R.string.ask_ai_replies_greeting
        "thanks" -> R.string.ask_ai_replies_thanks
        "about" -> R.string.ask_ai_replies_about
        "blocked" -> R.string.ask_ai_replies_blocked
        "off_topic" -> R.string.ask_ai_replies_off_topic
        "personal_data" -> R.string.ask_ai_replies_personal_data
        "self_harm" -> R.string.ask_ai_replies_self_harm
        "unavailable" -> R.string.ask_ai_replies_unavailable
        "busy" -> R.string.ask_ai_replies_busy
        "eligibility" -> R.string.ask_ai_replies_eligibility
        "recommend" -> R.string.ask_ai_replies_recommend
        else -> R.string.ask_ai_replies_error
    })

    /** A programme or institution opens in the app; another page of EduLaunch or an official site opens in the browser. */
    private fun openSource(s: AskSource) {
        val programme = Regex("^/teroka/([0-9a-f-]{36})").find(s.url)?.groupValues?.get(1)
        val institution = Regex("^/teroka\\?institutionId=([0-9a-f-]{36})").find(s.url)?.groupValues?.get(1)
        when {
            programme != null -> openProgramme(programme)
            institution != null -> openUniversity(institution)
            s.url.startsWith("/") -> openLink("${BuildConfig.WEB_URL}/${if (english) "en" else "ms"}${s.url}")
            s.url.startsWith("http") -> openLink(s.url)
        }
    }

    /** The question box and the send button, at the end of the chat. */
    private fun Blocks.input() {
        val field = textField(R.string.ask_ai_label, draft, hint = str(R.string.ask_ai_placeholder),
            inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, top = 18)
        field.filters = arrayOf(android.text.InputFilter.LengthFilter(400))
        field.imeOptions = EditorInfo.IME_ACTION_SEND
        lateinit var send: com.google.android.material.button.MaterialButton
        field.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(e: android.text.Editable?) {
                draft = e?.toString().orEmpty()
                send.enableWhen(!pending && draft.trim().length >= 3)
            }
        })
        field.setOnEditorActionListener { _, action, event ->
            val enter = action == EditorInfo.IME_ACTION_SEND || (event?.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            if (enter) ask(draft)
            enter
        }
        send = button(R.string.ask_ai_ask, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { ask(draft) }
        send.enableWhen(!pending && draft.trim().length >= 3)
        text(str(R.string.ask_ai_disclaimer), 12f, color = R.color.muted)
    }

    private fun ask(question: String) {
        val text = question.trim()
        if (text.length < 3 || pending) return
        val earlier = turns.map { it.question }
        val turn = Turn(next++, text)
        turns += turn
        while (turns.size > KEEP) turns.removeAt(0)
        draft = ""
        rebuild()
        scrollToEnd()
        send(turn, earlier)
    }

    private fun retry(id: Int) {
        val turn = turns.find { it.id == id } ?: return
        if (pending) return
        turn.reply = null
        rebuild()
        send(turn, turns.takeWhile { it.id != id }.map { it.question })
    }

    private fun send(turn: Turn, earlier: List<String>) {
        lifecycleScope.launch {
            turn.reply = try {
                AskApi.ask(turn.question, english, earlier)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if ((e as? ApiException)?.status == 401) openOnce(SessionExpiredActivity::class.java)
                AskReply("error")
            }
            rebuild()
            scrollToEnd()
        }
    }

    private fun scrollToEnd() {
        val scroll = blocks.column.parent as? ScrollView ?: return
        scroll.post { scroll.fullScroll(ScrollView.FOCUS_DOWN) }
    }
}
