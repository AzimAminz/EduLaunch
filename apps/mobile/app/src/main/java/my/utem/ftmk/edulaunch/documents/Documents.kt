package my.utem.ftmk.edulaunch.documents

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.text.format.Formatter
import android.util.Log
import android.view.Gravity
import android.view.View
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.net.toUri
import androidx.core.view.isVisible
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewModelScope
import com.google.android.material.progressindicator.LinearProgressIndicator
import java.io.IOException
import java.util.Calendar
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.MAX_SLIP_BYTES
import my.utem.ftmk.edulaunch.data.MAX_SUBJECTS
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.RecordProblem
import my.utem.ftmk.edulaunch.data.RecordSave
import my.utem.ftmk.edulaunch.data.ResultsForm
import my.utem.ftmk.edulaunch.data.SlipApi
import my.utem.ftmk.edulaunch.data.SlipException
import my.utem.ftmk.edulaunch.data.SlipFailure
import my.utem.ftmk.edulaunch.data.SlipFlag
import my.utem.ftmk.edulaunch.data.Subject
import my.utem.ftmk.edulaunch.data.SubjectGrade
import my.utem.ftmk.edulaunch.data.examYears
import my.utem.ftmk.edulaunch.data.matchSlipRows
import my.utem.ftmk.edulaunch.data.parseSlipReading
import my.utem.ftmk.edulaunch.data.problemWith
import my.utem.ftmk.edulaunch.data.sortRows
import my.utem.ftmk.edulaunch.data.startingRows
import my.utem.ftmk.edulaunch.home.BlockActivity
import my.utem.ftmk.edulaunch.home.Detail
import my.utem.ftmk.edulaunch.home.FeaturePage
import my.utem.ftmk.edulaunch.home.FeaturePageActivity
import my.utem.ftmk.edulaunch.home.Go
import my.utem.ftmk.edulaunch.home.PageAction
import my.utem.ftmk.edulaunch.home.ResultLine
import my.utem.ftmk.edulaunch.home.inEnglish
import my.utem.ftmk.edulaunch.home.missingSubjects
import my.utem.ftmk.edulaunch.home.subjectGroup
import my.utem.ftmk.edulaunch.home.toLines
import my.utem.ftmk.edulaunch.merit.EligibilityActivity
import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import my.utem.ftmk.edulaunch.onboarding.LevelChoice
import my.utem.ftmk.edulaunch.onboarding.LevelStore
import my.utem.ftmk.edulaunch.system.SessionExpiredActivity
import my.utem.ftmk.edulaunch.ui.Blocks
import my.utem.ftmk.edulaunch.ui.ButtonStyle
import my.utem.ftmk.edulaunch.ui.ChipSpec
import my.utem.ftmk.edulaunch.ui.Tone
import my.utem.ftmk.edulaunch.ui.enableWhen
import my.utem.ftmk.edulaunch.ui.openOnce

// Figma section "8 · Dokumen akademik". Choosing a file uses the phone's picker and checks that it can be opened (a
// locked or damaged PDF, or one that is too big, goes to "Fail belum dapat dibaca"). The content service then reads
// the subjects and grades, like on the website; the file is not stored, and nothing is saved before the student confirms.

/** M21 / PDF input & consent. */
class DocumentsActivity : BlockActivity(activeTab = null, showTabs = false) {
    private val picker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> uri?.let(::check) }

    override fun Blocks.build() {
        eyebrow(R.string.docs_eyebrow)
        title(R.string.docs_title)
        // Grade targets exist only for Form 4–5 students, so only they are pointed to them.
        if (LevelStore.load(activity)?.level == EducationLevel.FORM4_5) intro(R.string.docs_intro)
        infoCard(str(R.string.docs_upload_title), str(R.string.docs_upload_body), Tone.BLUE)
        button(R.string.docs_choose_file, R.drawable.ic_upload, radius = 16) {
            picker.launch(arrayOf("application/pdf", "image/jpeg", "image/png", "image/webp"))
        }
        infoCard(str(R.string.docs_consent_title), str(R.string.docs_consent_body))
        button(R.string.docs_manual, R.drawable.ic_action_pencil, style = ButtonStyle.PLAIN, radius = 16) {
            openOnce(ResultEntryActivity::class.java)
        }
        picture(R.drawable.world_documents, 210, top = 40).apply {
            (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL
        }
    }

    /** Opens the file to count its pages; anything that cannot be opened is "not readable yet". */
    private fun check(uri: Uri) {
        var name = uri.lastPathSegment ?: "-"
        var size = 0L
        val pdf = contentResolver.getType(uri) == "application/pdf"
        val pages = try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    c.getString(0)?.let { name = it }
                    size = c.getLong(1)
                }
            }
            if (pdf) {
                contentResolver.openFileDescriptor(uri, "r")!!.use { fd -> PdfRenderer(fd).use { it.pageCount } }
            } else {
                contentResolver.openInputStream(uri)!!.use { 1 }
            }
        } catch (e: Exception) {
            Log.w("Documents", "Could not open the chosen file", e)
            0
        }
        when {
            pages == 0 -> openUnreadable(SlipFailure.UNREADABLE)
            pdf && size > MAX_SLIP_BYTES -> openUnreadable(SlipFailure.SIZE) // a photo is made smaller first
            else -> openOnce(SelectedDocumentActivity::class.java) {
                putExtra("name", name)
                putExtra("size", size)
                putExtra("pages", pages)
                putExtra("uri", uri.toString())
            }
        }
    }
}

/** Where the reading has got to; kept here so turning the phone does not send the slip again. */
class SlipViewModel(app: Application) : AndroidViewModel(app) {
    sealed interface State {
        data object Reading : State
        data class Done(val body: String) : State
        data class Failed(val reason: SlipFailure) : State
        data object SignedOut : State
    }

    private val _state = MutableStateFlow<State?>(null)
    val state = _state.asStateFlow()

    fun start(uri: Uri) {
        if (_state.value == State.Reading || _state.value is State.Done) return
        _state.value = State.Reading
        viewModelScope.launch {
            _state.value = try {
                val (mime, bytes) = withContext(Dispatchers.IO) { getApplication<Application>().prepareSlip(uri) }
                val body = SlipApi.read(mime, bytes)
                val found = matchSlipRows(parseSlipReading(body).rows, CatalogueApi.subjects().filter { it.qualification == "spm" })
                if (found.isEmpty()) State.Failed(SlipFailure.NO_SUBJECTS) else State.Done(body)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("Documents", "Could not read the slip", e)
                when {
                    e is SlipException -> State.Failed(e.reason)
                    e is ApiException && e.status == 401 -> State.SignedOut
                    e is IOException -> State.Failed(SlipFailure.OFFLINE)
                    else -> State.Failed(SlipFailure.GENERIC)
                }
            }
        }
    }
}

/** M22 / Selected PDF & processing: sends the slip to be read, then opens the review. */
class SelectedDocumentActivity : BlockActivity(activeTab = null, showTabs = false) {
    private val slip: SlipViewModel by viewModels()
    private val uri by lazy { intent.getStringExtra("uri").orEmpty().toUri() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (slip.state.value == null) slip.start(uri)
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) { slip.state.collect(::show) }
        }
    }

    private fun show(state: SlipViewModel.State?) {
        when (state) {
            is SlipViewModel.State.Done -> {
                openOnce(ReviewReadingActivity::class.java) { putExtras(this@SelectedDocumentActivity.intent).putExtra("reading", state.body) }
                finish()
            }
            is SlipViewModel.State.Failed -> when (state.reason) {
                // Another file is needed; the other failures can be tried again with this one.
                SlipFailure.SIZE, SlipFailure.UNREADABLE, SlipFailure.NO_SUBJECTS -> {
                    openUnreadable(state.reason)
                    finish()
                }
                else -> rebuild()
            }
            SlipViewModel.State.SignedOut -> {
                openOnce(SessionExpiredActivity::class.java)
                finish()
            }
            else -> rebuild()
        }
    }

    override fun Blocks.build() {
        val pages = intent.getIntExtra("pages", 1)
        val size = intent.getLongExtra("size", 0)
        val failed = slip.state.value as? SlipViewModel.State.Failed
        eyebrow(R.string.selected_eyebrow)
        title(R.string.selected_title)
        if (failed == null) intro(R.string.selected_intro)
        val meta = resources.getQuantityString(R.plurals.selected_pages, pages, pages) +
            if (size > 0) " • " + Formatter.formatShortFileSize(activity, size) else ""
        infoCard(intent.getStringExtra("name").orEmpty(), meta)
        infoCard(str(R.string.selected_consent_title), str(R.string.selected_consent_body), Tone.MINT)
        if (failed == null) {
            add(LinearProgressIndicator(activity).apply {
                isIndeterminate = true
                trackThickness = dp(8)
                trackCornerRadius = dp(4)
                trackColor = getColor(R.color.line)
                setIndicatorColor(getColor(R.color.yellow))
            })
            text(str(R.string.selected_reading), 16f)
        } else {
            card(Tone.CREAM, radius = 16, padding = 16, innerGap = 6) {
                text(str(when (failed.reason) {
                    SlipFailure.OFFLINE -> R.string.results_offline
                    SlipFailure.BUSY -> R.string.slip_error_busy
                    else -> R.string.slip_error_generic
                }), 15f, R.font.outfit_medium, top = 0)
            }
            button(R.string.catalogue_retry, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { slip.start(uri) }
            button(R.string.docs_manual, R.drawable.ic_action_pencil, style = ButtonStyle.OUTLINED, radius = 16) {
                openOnce(ResultEntryActivity::class.java)
                finish()
            }
        }
        picture(R.drawable.rimau_hourglass, 154, top = 60).apply {
            (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL
        }
    }
}

/** The review as the student leaves it, kept when the phone is turned. */
class ReviewViewModel : ViewModel() {
    /** A subject in the review; [reason] is set while the reading needs checking. */
    class Row(val line: ResultLine, var reason: String? = null)

    class Review(val subjects: List<Subject>, val rows: MutableList<Row>, var year: Int?, val replaces: Boolean)

    var review: Review? = null
    var confirmed = false
}

/** M23 / Semak bacaan · betulkan yang ditanda sahaja. */
class ReviewReadingActivity : BlockActivity(activeTab = null, gap = 14, showTabs = false) {
    private val model: ReviewViewModel by viewModels()
    private var failed: Boolean? = null // null while loading; true when offline
    private var saving = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (model.review == null) load()
    }

    private fun load() {
        failed = null
        rebuild()
        lifecycleScope.launch {
            try {
                val reading = parseSlipReading(intent.getStringExtra("reading")!!)
                val subjects = CatalogueApi.subjects().filter { it.qualification == "spm" }
                val saved = ProfileApi.currentRecord("spm", "actual", null)
                val rows = matchSlipRows(reading.rows, subjects).map { m ->
                    ReviewViewModel.Row(
                        ResultLine(m.grade.subjectId, m.grade.customName, m.grade.grade),
                        m.flags.takeIf { it.isNotEmpty() }?.joinToString(" · ") { reasonFor(it, m.readAs) },
                    )
                }
                val year = reading.examYear?.takeIf { it in examYears(Calendar.getInstance().get(Calendar.YEAR)) }
                model.review = ReviewViewModel.Review(subjects, rows.toMutableList(), year, replaces = saved != null)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("ReviewReading", "Could not prepare the review", e)
                if (e is ApiException && e.status == 401) {
                    openOnce(SessionExpiredActivity::class.java)
                    return@launch
                }
                failed = e is IOException
            }
            rebuild()
        }
    }

    private fun reasonFor(flag: SlipFlag, readAs: String) = when (flag) {
        SlipFlag.LOW_CONFIDENCE -> getString(R.string.slip_flag_low_confidence)
        SlipFlag.NO_GRADE -> getString(R.string.slip_flag_no_grade)
        SlipFlag.UNKNOWN_CODE -> getString(R.string.slip_flag_unknown_code)
        SlipFlag.NAME_DIFFERS -> getString(R.string.slip_flag_name_differs, readAs)
        SlipFlag.NOT_IN_LIST -> getString(R.string.slip_flag_not_in_list)
    }

    override fun Blocks.build() {
        eyebrow(R.string.review_eyebrow, 11f)
        val review = model.review
        if (review == null) {
            when (val offline = failed) {
                null -> intro(R.string.selected_reading)
                else -> {
                    card(Tone.CREAM, radius = 16, padding = 16, innerGap = 6) {
                        text(str(if (offline) R.string.results_offline else R.string.results_load_failed), 15f, R.font.outfit_medium, top = 0)
                    }
                    button(R.string.catalogue_retry, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { load() }
                }
            }
            return
        }
        val rows = review.rows
        val english = inEnglish
        val name: (Subject) -> String = { it.label(english) }
        val byId = review.subjects.associateBy { it.id }
        val flagged = rows.count { it.reason != null }
        title(if (flagged > 0) str(R.string.review_title, rows.size, flagged) else str(R.string.review_title_done, rows.size), 24f)
        chips(listOfNotNull(
            ChipSpec(review.year?.let { str(R.string.review_slip, it) } ?: str(R.string.review_slip_no_year), Tone.BLUE, semibold = true, sizeSp = 12f, padH = 9, padV = 5),
            ChipSpec(str(R.string.review_sure, rows.size - flagged), Tone.MINT, semibold = true, sizeSp = 12f, padH = 9, padV = 5),
            ChipSpec(str(R.string.review_check, flagged), Tone.YELLOW, semibold = true, sizeSp = 12f, padH = 9, padV = 5).takeIf { flagged > 0 },
        ))
        val file = LinearLayout(activity).apply {
            gravity = Gravity.CENTER_VERTICAL
            background = rounded(Tone.WHITE, 12)
            setPadding(dp(14), dp(10), dp(14), dp(10))
            addView(textView(intent.getStringExtra("name").orEmpty(), 14f, R.font.outfit_semibold), LinearLayout.LayoutParams(0, -2, 1f))
            addView(textView(str(R.string.review_view_file), 13f, R.font.outfit_semibold))
        }
        clickable(file) { viewFile() }
        add(file)
        val yearCard = card(radius = 12, padding = 14, paddingV = 10, onClick = {}) {
            pairs(listOf(str(R.string.entry_year) to (review.year?.let { str(R.string.entry_spm_year, it) } ?: str(R.string.results_year_none))),
                14f, R.font.outfit_semibold, top = 0)
        }
        yearCard.setOnClickListener {
            val years = examYears(Calendar.getInstance().get(Calendar.YEAR))
            pickFrom(yearCard, years.map { str(R.string.entry_spm_year, it) }) { i -> review.year = years[i]; changed() }
        }
        if (rows.isNotEmpty()) card(radius = 16, padding = 14, paddingV = 6, innerGap = 0) {
            rows.toList().forEach { r ->
                readRow(r, r.line.customName ?: byId[r.line.subjectId]?.let(name) ?: str(R.string.results_unknown_subject)) {
                    rows.remove(r)
                    changed()
                }
            }
        }
        val adder = textView(str(R.string.review_add), 15f, R.font.outfit_semibold).apply {
            gravity = Gravity.CENTER
            setBackgroundResource(R.drawable.bg_add_dashed)
            setPadding(dp(16), dp(14), dp(16), dp(14))
        }
        clickable(adder) {
            val missing = missingSubjects(review.subjects, rows.map { it.line }, name)
            when {
                rows.size >= MAX_SUBJECTS -> Toast.makeText(activity, R.string.results_problem_too_many, Toast.LENGTH_SHORT).show()
                missing.isEmpty() -> Toast.makeText(activity, R.string.subject_all_added, Toast.LENGTH_SHORT).show()
                else -> pickFrom(adder, missing.map(name)) { i ->
                    rows.add(ReviewViewModel.Row(ResultLine(missing[i].id, null, ""), str(R.string.slip_flag_choose_grade)))
                    changed()
                }
            }
        }
        add(adder)
        text(str(R.string.subject_add_hint), 13f, color = R.color.muted, top = 8)
        // A compulsory subject that is absent was most likely not read.
        val absent = review.subjects.filter { s -> s.isMandatory && rows.none { it.line.subjectId == s.id } }
        if (absent.isNotEmpty()) note(str(R.string.entry_summary_missing, rows.size, absent.joinToString(", ", transform = name)), caution = true)
        if (review.replaces) note(R.string.review_replaces, caution = true)
        val confirmed = model.confirmed
        val box = textView(if (confirmed) "✓" else "", 13f, R.font.outfit_bold, R.color.white).apply {
            gravity = Gravity.CENTER
            background = if (confirmed) rounded(Tone.NAVY, 5) else rounded(Tone.WHITE, 5, Tone.NAVY, 2)
        }
        val confirm = LinearLayout(activity).apply {
            gravity = Gravity.CENTER_VERTICAL
            minimumHeight = dp(40)
            addView(box, LinearLayout.LayoutParams(dp(20), dp(20)))
            addView(textView(str(R.string.review_confirm), 13f, R.font.outfit_medium), LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(10) })
            contentDescription = str(R.string.review_confirm)
            isSelected = confirmed
        }
        clickable(confirm) { model.confirmed = !confirmed; rebuild() }
        add(confirm)
        button(if (saving) str(R.string.results_saving) else str(R.string.review_save, rows.size), R.drawable.ic_check_circle) { save(review) }
            .enableWhen(confirmed && flagged == 0 && absent.isEmpty() && !saving)
        button(R.string.review_manual, R.drawable.ic_action_pencil, style = ButtonStyle.OUTLINED) { openOnce(ResultEntryActivity::class.java) }
        text(str(R.string.review_note), 12f, color = R.color.muted)
    }

    /** The student confirmed the list as it was, so a change asks again. */
    private fun changed() {
        model.confirmed = false
        rebuild()
    }

    /** "✓ Bahasa Melayu  [A ⌄]  ×"; a flagged one is cream, with why it needs checking underneath. */
    private fun Blocks.readRow(r: ReviewViewModel.Row, name: String, onRemove: () -> Unit) {
        val reason = r.reason
        val flagged = reason != null
        val row = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        val line = LinearLayout(activity).apply { gravity = Gravity.CENTER_VERTICAL }
        line.addView(textView(if (flagged) "!" else "✓", 11f, R.font.outfit_bold).apply {
            gravity = Gravity.CENTER
            background = rounded(if (flagged) Tone.YELLOW else Tone.MINT, 10)
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }, LinearLayout.LayoutParams(dp(20), dp(20)))
        line.addView(textView(name, 14f, R.font.outfit_medium), LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(8) })
        val grade = layoutInflater.inflate(R.layout.item_subject_row, column, false).findViewById<TextView>(R.id.grade).also { (it.parent as LinearLayout).removeView(it) }
        grade.text = r.line.grade.ifEmpty { "–" }
        grade.contentDescription = str(R.string.subject_grade, name, r.line.grade.ifEmpty { str(R.string.results_no_grade) })
        grade.background = rounded(Tone.WHITE, 8, if (flagged) Tone.YELLOW else Tone.LINE, if (flagged) 2 else 1)
        grade.setOnClickListener {
            pickFrom(grade, ResultsForm.ACTUAL.grades) { i ->
                r.line.grade = ResultsForm.ACTUAL.grades[i]
                r.reason = null
                changed()
            }
        }
        line.addView(grade, LinearLayout.LayoutParams(dp(62), -2).apply { marginStart = dp(8) })
        line.addView(android.widget.ImageButton(activity).apply {
            setImageResource(R.drawable.ic_remove)
            imageTintList = android.content.res.ColorStateList.valueOf(getColor(R.color.muted))
            background = null
            contentDescription = str(R.string.subject_remove, name)
            setOnClickListener { onRemove() }
        }, LinearLayout.LayoutParams(dp(40), dp(40)))
        row.addView(line)
        if (reason != null) {
            row.background = rounded(Tone.CREAM, 10)
            row.setPadding(dp(8), dp(9), dp(8), dp(9))
            val why = LinearLayout(activity).apply {
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(28), dp(4), 0, 0)
                addView(textView(reason, 12f), LinearLayout.LayoutParams(0, -2, 1f))
            }
            // With a grade on it, the reading may simply be right.
            if (r.line.grade.isNotEmpty()) {
                val right = textView(str(R.string.review_row_right), 12f, R.font.outfit_semibold).apply {
                    gravity = Gravity.CENTER
                    minHeight = dp(40)
                    background = rounded(Tone.WHITE, 8, Tone.LINE)
                    setPadding(dp(12), 0, dp(12), 0)
                    contentDescription = "$name: ${str(R.string.review_row_right)}"
                }
                clickable(right) { r.reason = null; changed() }
                why.addView(right, LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(8) })
            }
            row.addView(why)
        } else {
            row.setBackgroundResource(R.drawable.bg_subject_row)
            row.setPadding(0, dp(5), 0, dp(5))
        }
        add(row, 0)
    }

    private fun save(review: ReviewViewModel.Review) {
        if (saving) return
        saving = true
        rebuild()
        lifecycleScope.launch {
            val saved = saveSpmResults(review.year, review.rows.map { it.line.toGrade() })
            saving = false
            if (saved) {
                openOnce(ResultsSavedActivity::class.java)
                finish()
            } else {
                rebuild()
            }
        }
    }

    private fun viewFile() {
        val uri = intent.getStringExtra("uri")?.toUri() ?: return
        val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, contentResolver.getType(uri)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try {
            startActivity(view)
        } catch (_: android.content.ActivityNotFoundException) {
            Toast.makeText(this, R.string.review_no_viewer, Toast.LENGTH_SHORT).show()
        }
    }
}

/** Saves the student's actual SPM results and says what went wrong when it could not; true when saved. */
private suspend fun Activity.saveSpmResults(year: Int?, rows: List<SubjectGrade>): Boolean {
    ResultsForm.ACTUAL.problemWith(rows, year)?.let { problem ->
        val text = when (problem) {
            RecordProblem.NO_SUBJECTS -> R.string.results_problem_no_subjects
            RecordProblem.TOO_MANY -> R.string.results_problem_too_many
            else -> R.string.results_problem_missing_grade
        }
        Toast.makeText(this, text, Toast.LENGTH_LONG).show()
        return false
    }
    try {
        ProfileApi.me() // creates the profile if the student skipped onboarding
        ProfileApi.saveCurrentRecord(RecordSave("spm", "actual", year, null, rows))
        // Real SPM results mean the student has left school: Form 4–5 (or no level yet) becomes "Lepasan SPM".
        val level = LevelStore.load(this)?.level
        if (level == null || level == EducationLevel.FORM4_5) {
            val next = LevelChoice(EducationLevel.AFTER_SPM, null, null)
            ProfileApi.setEducationLevel(next)
            LevelStore.save(this, next)
        }
        Toast.makeText(this, R.string.results_saved, Toast.LENGTH_SHORT).show()
        return true
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        Log.w("Documents", "Could not save the SPM results", e)
        when {
            e is IOException -> Toast.makeText(this, R.string.results_offline_save, Toast.LENGTH_LONG).show()
            e is ApiException && e.status == 401 -> openOnce(SessionExpiredActivity::class.java)
            else -> Toast.makeText(this, R.string.results_save_failed, Toast.LENGTH_LONG).show()
        }
        return false
    }
}

/** M24 / Results saved. The design's "top recommendations" card comes back with real ones (Cadangan program). */
class ResultsSavedActivity : BlockActivity(activeTab = null, showTabs = false) {
    override fun Blocks.build() {
        eyebrow(R.string.saved_results_eyebrow)
        title(R.string.saved_results_title)
        intro(R.string.saved_results_intro)
        infoCard(str(R.string.saved_results_next_title), str(R.string.saved_results_next_body), Tone.MINT)
        button(R.string.saved_results_check, R.drawable.ic_check_circle, radius = 16) { openOnce(EligibilityActivity::class.java) }
        picture(R.drawable.rimau_cheer, 210).apply { (layoutParams as LinearLayout.LayoutParams).gravity = Gravity.CENTER_HORIZONTAL }
    }
}

/**
 * M13 / Academic result entry: real SPM grades, typed in, saved as the student's actual SPM record (the same one
 * the academic profile and the website's Dokumen page show). Reached from "Isi manual", from the reading review and
 * from "SPM results are out"; a Form 4–5 student who saves here moves on to "Lepasan SPM".
 */
class ResultEntryActivity : BlockActivity(activeTab = null, gap = 10) {
    private class Entry(val subjects: List<Subject>, val lines: MutableList<ResultLine>, var year: Int?)

    private var entry: Entry? = null
    private var failed: Boolean? = null // null while loading; true when offline
    private var saving = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        load()
    }

    private fun load() {
        entry = null
        failed = null
        rebuild()
        lifecycleScope.launch {
            try {
                val subjects = CatalogueApi.subjects().filter { it.qualification == "spm" }
                val record = ProfileApi.currentRecord("spm", "actual", null)
                val name = nameOf()
                val rows = record?.subjects?.let { sortRows(it, subjects, name) } ?: startingRows(subjects, name)
                entry = Entry(subjects, rows.toLines(), record?.examYear)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("ResultEntry", "Could not load the SPM results", e)
                if (e is ApiException && e.status == 401) {
                    openOnce(SessionExpiredActivity::class.java)
                    return@launch
                }
                failed = e is IOException
            }
            rebuild()
        }
    }

    private fun nameOf(): (Subject) -> String {
        val english = inEnglish
        return { it.label(english) }
    }

    override fun Blocks.build() {
        eyebrow(R.string.entry_eyebrow)
        title(R.string.entry_title)
        intro(R.string.entry_intro)
        add(layoutInflater.inflate(R.layout.include_upload_banner, column, false).also { banner ->
            banner.findViewById<View>(R.id.button_upload).setOnClickListener { openOnce(DocumentsActivity::class.java) }
        })
        val entry = entry
        if (entry == null) {
            when (val offline = failed) {
                null -> intro(R.string.results_loading)
                else -> {
                    card(Tone.CREAM, radius = 16, padding = 16, innerGap = 6) {
                        text(str(if (offline) R.string.results_offline else R.string.results_load_failed), 15f, R.font.outfit_medium, top = 0)
                    }
                    button(R.string.catalogue_retry, R.drawable.ic_arrow_right, iconAtEnd = true, radius = 16) { load() }
                }
            }
            return
        }
        val name = nameOf()
        card {
            pairs(listOf(str(R.string.entry_qualification) to "SPM"), 19f, R.font.outfit_semibold, top = 0)
        }
        card(onClick = {}) {
            pairs(listOf(str(R.string.entry_year) to (entry.year?.let { str(R.string.entry_spm_year, it) } ?: str(R.string.results_year_none))),
                19f, R.font.outfit_semibold, top = 0)
        }.let { yearCard ->
            yearCard.setOnClickListener {
                val years = examYears(Calendar.getInstance().get(Calendar.YEAR))
                pickFrom(yearCard, years.map { str(R.string.entry_spm_year, it) }) { i -> entry.year = years[i]; rebuild() }
            }
        }
        val byId = entry.subjects.associateBy { it.id }
        if (entry.lines.isNotEmpty()) card(radius = 16, padding = 16, paddingV = 12, innerGap = 0) {
            entry.lines.forEach { line ->
                val row = layoutInflater.inflate(R.layout.item_subject_row, column, false)
                val subject = byId[line.subjectId]
                val label = line.customName ?: subject?.let(name) ?: str(R.string.results_unknown_subject)
                row.findViewById<TextView>(R.id.name).text = label
                row.findViewById<TextView>(R.id.category).apply {
                    val group = subjectGroup(subject)
                    isVisible = group != null
                    text = group
                }
                row.findViewById<View>(R.id.target).isVisible = false
                row.findViewById<TextView>(R.id.grade).apply {
                    text = line.grade.ifEmpty { "–" }
                    contentDescription = str(R.string.subject_grade, label, line.grade.ifEmpty { str(R.string.results_no_grade) })
                    setOnClickListener { pickFrom(this, ResultsForm.ACTUAL.grades) { i -> line.grade = ResultsForm.ACTUAL.grades[i]; rebuild() } }
                }
                row.findViewById<View>(R.id.remove).apply {
                    contentDescription = str(R.string.subject_remove, label)
                    setOnClickListener { entry.lines.remove(line); rebuild() }
                }
                add(row, 0)
            }
        }
        val adder = textView(str(R.string.subject_add), 15f, R.font.outfit_semibold).apply {
            gravity = Gravity.CENTER
            setBackgroundResource(R.drawable.bg_add_dashed)
            setPadding(dp(16), dp(14), dp(16), dp(14))
        }
        clickable(adder) {
            val missing = missingSubjects(entry.subjects, entry.lines, name)
            when {
                entry.lines.size >= MAX_SUBJECTS -> Toast.makeText(activity, R.string.results_problem_too_many, Toast.LENGTH_SHORT).show()
                missing.isEmpty() -> Toast.makeText(activity, R.string.subject_all_added, Toast.LENGTH_SHORT).show()
                else -> pickFrom(adder, missing.map(name)) { i -> entry.lines.add(ResultLine(missing[i].id, null, "")); rebuild() }
            }
        }
        add(adder)
        text(str(R.string.subject_add_hint), 13f, color = R.color.muted, top = 8)

        // Every SPM candidate sits the compulsory subjects, so a list without one is probably incomplete.
        val absent = entry.subjects.filter { s -> s.isMandatory && entry.lines.none { it.subjectId == s.id } }
        val complete = absent.isEmpty()
        val summary = if (complete) str(R.string.entry_summary, entry.lines.size)
        else str(R.string.entry_summary_missing, entry.lines.size, absent.joinToString(", ", transform = name))
        add(textView(summary, 13f, R.font.outfit_medium).apply {
            background = rounded(if (complete) Tone.MINT else Tone.CREAM, 12)
            setPadding(dp(14), dp(10), dp(14), dp(10))
        })
        button(if (saving) R.string.results_saving else R.string.entry_check_choices, radius = 16, wrap = true) { save(entry) }.enableWhen(complete && !saving)
        text(str(R.string.entry_note), 12f, color = R.color.muted)
    }

    private fun save(entry: Entry) {
        if (saving) return
        saving = true
        rebuild()
        lifecycleScope.launch {
            if (saveSpmResults(entry.year, entry.lines.map(ResultLine::toGrade))) openOnce(ResultsSavedActivity::class.java)
            saving = false
            rebuild()
        }
    }
}

/** M / Fail belum dapat dibaca. */
val unreadablePage = FeaturePage(
    eyebrow = R.string.unreadable_eyebrow, title = R.string.unreadable_title, intro = R.string.unreadable_intro,
    illustration = R.drawable.rimau_detective, activeTab = null,
    details = listOf(
        Detail(R.string.unreadable_kept_title, R.string.unreadable_kept_body),
        Detail(R.string.unreadable_continue_title, R.string.unreadable_continue_body),
    ),
    actions = listOf(
        PageAction(R.string.unreadable_other_file, R.drawable.ic_upload, Go.To(DocumentsActivity::class.java)),
        PageAction(R.string.docs_manual, R.drawable.ic_action_pencil, Go.To(ResultEntryActivity::class.java)),
    ),
)

/** The page above, saying what was wrong with the file when that is known. */
class UnreadableFileActivity : FeaturePageActivity(unreadablePage) {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = when (intent.getStringExtra("reason")) {
            SlipFailure.SIZE.name -> R.string.slip_error_size
            SlipFailure.NO_SUBJECTS.name -> R.string.slip_error_no_subjects
            else -> return
        }
        findViewById<TextView>(R.id.intro).setText(text)
    }
}

private fun Activity.openUnreadable(reason: SlipFailure) =
    openOnce(UnreadableFileActivity::class.java) { putExtra("reason", reason.name) }
