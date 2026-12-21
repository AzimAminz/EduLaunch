package my.utem.ftmk.edulaunch.home

import android.content.Context
import android.os.Bundle
import android.text.InputType
import android.util.Log
import android.view.Gravity
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.annotation.StringRes
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.PopupMenu
import androidx.core.content.res.ResourcesCompat
import androidx.core.view.isEmpty
import androidx.core.view.isVisible
import androidx.core.view.updateLayoutParams
import androidx.lifecycle.lifecycleScope
import com.google.android.material.chip.ChipGroup
import java.io.IOException
import java.util.Calendar
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.AcademicRecord
import my.utem.ftmk.edulaunch.data.ApiException
import my.utem.ftmk.edulaunch.data.CatalogueApi
import my.utem.ftmk.edulaunch.data.Field
import my.utem.ftmk.edulaunch.data.FormYear
import my.utem.ftmk.edulaunch.data.HIGHER_GRADES
import my.utem.ftmk.edulaunch.data.HigherDetails
import my.utem.ftmk.edulaunch.data.HigherInput
import my.utem.ftmk.edulaunch.data.MATRICULATION_STREAMS
import my.utem.ftmk.edulaunch.data.MAX_SEMESTERS
import my.utem.ftmk.edulaunch.data.MAX_SUBJECTS
import my.utem.ftmk.edulaunch.data.MUET_BANDS
import my.utem.ftmk.edulaunch.data.ProfileApi
import my.utem.ftmk.edulaunch.data.RecordProblem
import my.utem.ftmk.edulaunch.data.RecordSave
import my.utem.ftmk.edulaunch.data.ResultsForm
import my.utem.ftmk.edulaunch.data.Subject
import my.utem.ftmk.edulaunch.data.SubjectGrade
import my.utem.ftmk.edulaunch.data.check
import my.utem.ftmk.edulaunch.data.examYears
import my.utem.ftmk.edulaunch.data.formYears
import my.utem.ftmk.edulaunch.data.hasCgpa
import my.utem.ftmk.edulaunch.data.hasProgramme
import my.utem.ftmk.edulaunch.data.hasSemesters
import my.utem.ftmk.edulaunch.data.problemWith
import my.utem.ftmk.edulaunch.data.qualificationLevelsFor
import my.utem.ftmk.edulaunch.data.requiresSubjects
import my.utem.ftmk.edulaunch.data.rowsForStream
import my.utem.ftmk.edulaunch.data.sortRows
import my.utem.ftmk.edulaunch.data.startingRows
import my.utem.ftmk.edulaunch.documents.DocumentsActivity
import my.utem.ftmk.edulaunch.documents.ResultEntryActivity
import my.utem.ftmk.edulaunch.explore.ExploreActivity
import my.utem.ftmk.edulaunch.merit.MeritLabActivity
import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import my.utem.ftmk.edulaunch.onboarding.LevelChoice
import my.utem.ftmk.edulaunch.onboarding.LevelStore
import my.utem.ftmk.edulaunch.onboarding.Qualification
import my.utem.ftmk.edulaunch.roadmap.RoadmapActivity
import my.utem.ftmk.edulaunch.system.SessionExpiredActivity
import my.utem.ftmk.edulaunch.ui.openOnce
import my.utem.ftmk.edulaunch.ui.setUpScreen

/** The versions of the academic profile (Figma section "3.1 · Profil akademik ikut tahap", plus actual SPM). */
enum class AcademicForm { FORM1_3, FORM4_5, AFTER_SPM, PRE_U, DIPLOMA, CERTIFICATE }

private val diplomas = setOf(Qualification.DIPLOMA, Qualification.DVM, Qualification.DKM)

/** The version for a level; a student who has not chosen a level yet sees the Form 4–5 targets. */
fun LevelChoice?.academicForm(): AcademicForm = when (this?.level) {
    EducationLevel.FORM1_3 -> AcademicForm.FORM1_3
    EducationLevel.FORM4_5, null -> AcademicForm.FORM4_5
    EducationLevel.AFTER_SPM -> AcademicForm.AFTER_SPM
    EducationLevel.AFTER_CERTIFICATE -> AcademicForm.CERTIFICATE
    EducationLevel.AFTER_PREU -> if (qualification in diplomas) AcademicForm.DIPLOMA else AcademicForm.PRE_U
}

/** A row of results being edited: an official subject (or one typed on the website) and its grade, blank until chosen. */
class ResultLine(val subjectId: String, val customName: String?, var grade: String) {
    fun toGrade() = SubjectGrade(subjectId, grade, customName)
}

fun List<SubjectGrade>.toLines() = map { ResultLine(it.subjectId, it.customName, it.grade) }.toMutableList()

val Context.inEnglish: Boolean get() = resources.configuration.locales[0].language == "en"

/** "Wajib · Bahasa" under a subject's name, or null when the list says nothing about it. */
fun Context.subjectGroup(subject: Subject?): String? {
    val group = when (subject?.category) {
        "core" -> R.string.category_core
        "language" -> R.string.category_language
        "science" -> R.string.category_science
        "humanities" -> R.string.category_humanities
        "religion" -> R.string.category_religion
        "technical" -> R.string.category_technical
        "business" -> R.string.category_business
        "arts" -> R.string.category_arts
        "other" -> R.string.category_other
        else -> null
    }
    val parts = listOfNotNull(getString(R.string.category_compulsory).takeIf { subject?.isMandatory == true }, group?.let(::getString))
    return parts.joinToString(" · ").ifEmpty { null }
}

/** The official subjects not on the list yet: compulsory ones first, then by name. */
fun missingSubjects(subjects: List<Subject>, lines: List<ResultLine>, name: (Subject) -> String) =
    subjects.filter { s -> lines.none { it.subjectId == s.id } }
        .sortedWith(compareBy<Subject> { !it.isMandatory }.thenBy(String.CASE_INSENSITIVE_ORDER, name))

/**
 * Profil akademik (Figma section 3.1): one screen, a version per education level. Opened from the profile
 * ("Urus akademik / dokumen") and from the Form 1–3 dashboard. The level comes from this phone's copy and is
 * checked with the profile service; tapping the eyebrow (or a qualification chip) changes it.
 *
 * Everything is read from and saved to the profile service, like the website's Dokumen page: Form 1–3 school
 * grades and Form 4–5 SPM targets (one record per form year), actual SPM after SPM, and after a certificate,
 * pre-university or diploma the qualification itself (year, CGPA, MUET, field, programme, grades) with a link to
 * the basic SPM results.
 */
class AcademicProfileActivity : AppCompatActivity() {
    private var choice: LevelChoice? = null
    private lateinit var blocks: LinearLayout
    private var loadJob: Job? = null
    private var saving = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setUpScreen(R.layout.activity_academic_profile)
        setUpChrome(active = null)
        blocks = findViewById(R.id.blocks)

        findViewById<View>(R.id.button_upload).setOnClickListener { openOnce(DocumentsActivity::class.java) }
        findViewById<View>(R.id.eyebrow_row).apply {
            contentDescription = getString(R.string.academic_change_level)
            setOnClickListener { changeLevel(preselect = null) }
        }

        show(LevelStore.load(this))
        lifecycleScope.launch {
            val fresh = LevelStore.fetch(this@AcademicProfileActivity)
            if (fresh != null && fresh != choice) show(fresh)
        }
    }

    private fun show(level: LevelChoice?) {
        choice = level
        loadJob?.cancel()
        blocks.removeAllViews()
        when (val form = level.academicForm()) {
            AcademicForm.FORM1_3 -> showResults(ResultsForm.SCHOOL)
            AcademicForm.FORM4_5 -> showResults(ResultsForm.TARGET)
            AcademicForm.AFTER_SPM -> showResults(ResultsForm.ACTUAL)
            AcademicForm.PRE_U, AcademicForm.DIPLOMA, AcademicForm.CERTIFICATE -> showHigher(form)
        }
    }

    // ---- School grades, SPM targets and actual SPM ----

    /**
     * M / Profil akademik · Tingkatan 1–3 (school grades A–F), · Tingkatan 4–5 (SPM targets) and actual SPM after
     * SPM. Form 1–5 results are kept one record per form: the current form this year, earlier forms in the years
     * before.
     */
    private fun showResults(form: ResultsForm) {
        when (form) {
            ResultsForm.SCHOOL -> heading(R.string.academic_f13_eyebrow, R.string.academic_f13_title, R.string.academic_f13_intro, R.string.academic_f13_save)
            ResultsForm.TARGET -> heading(R.string.academic_f45_eyebrow, R.string.academic_f45_title, R.string.academic_f45_intro, R.string.academic_f45_save)
            ResultsForm.ACTUAL -> heading(R.string.academic_spm_eyebrow, R.string.academic_spm_title, R.string.academic_spm_intro, R.string.academic_spm_save)
        }
        val tabs = form.formYears(choice?.formYear, thisYear())
        if (form.perForm) {
            val forms = if (form == ResultsForm.SCHOOL) listOf(1, 2, 3) else listOf(4, 5)
            add(formField(forms, tabs.first().form) { getString(R.string.academic_form_n, it) })
        }
        val box = group()
        add(box)
        when (form) {
            ResultsForm.SCHOOL -> add(note(getString(R.string.academic_f13_note), caution = false))
            ResultsForm.TARGET -> add(note(getString(R.string.academic_f45_note), caution = true))
            ResultsForm.ACTUAL -> add(note(getString(R.string.academic_spm_note), caution = false))
        }
        loadResults(form, box, tabs, tabs.firstOrNull()?.year)
    }

    /** Reads the official subjects and the record for [year] (null for actual SPM: the latest), then shows them. */
    private fun loadResults(form: ResultsForm, box: LinearLayout, tabs: List<FormYear>, year: Int?): Unit =
        loadInto(box, retry = { loadResults(form, box, tabs, year) }) {
            val subjects = CatalogueApi.subjects().filter { it.qualification == form.qualification }
            val record = ProfileApi.currentRecord(form.qualification, form.kind, if (form.perForm) year else null)
            showTable(form, box, tabs, year, subjects, record)
        }

    private fun showTable(form: ResultsForm, box: LinearLayout, tabs: List<FormYear>, year: Int?, subjects: List<Subject>, record: AcademicRecord?) {
        box.removeAllViews()
        val english = inEnglish
        val name: (Subject) -> String = { it.label(english) }
        var examYear = if (form.perForm) year else record?.examYear

        if (form.perForm && tabs.size > 1) {
            add(dropdown(R.string.results_for, tabs.map { getString(R.string.results_form_year, it.form, it.year) },
                tabs.indexOfFirst { it.year == year }) { i -> if (tabs[i].year != year) loadResults(form, box, tabs, tabs[i].year) }, box)
        }
        if (form == ResultsForm.ACTUAL) add(yearField(R.string.results_exam_year, examYear) { examYear = it }, box)
        val tab = tabs.find { it.year == year }
        if (tab != null && tab != tabs.first()) add(note(getString(R.string.results_earlier_form, tab.form), caution = false), box)

        val lines = (record?.subjects?.let { sortRows(it, subjects, name) } ?: startingRows(subjects, name)).toLines()
        val title = getString(when (form) {
            ResultsForm.SCHOOL -> R.string.academic_f13_subjects
            ResultsForm.TARGET -> R.string.academic_f45_subjects
            ResultsForm.ACTUAL -> R.string.academic_spm_subjects
        })
        val hint = getString(if (form == ResultsForm.SCHOOL) R.string.academic_f13_subjects_hint else R.string.academic_spm_subjects_hint)
        add(resultsCard(title, hint, record?.confirmed == true, form.grades, subjects, lines, name), box)

        onSave {
            val rows = lines.map(ResultLine::toGrade)
            form.problemWith(rows, examYear)?.let { return@onSave it }
            save(RecordSave(form.qualification, form.kind, examYear, tab?.form, rows)) {
                loadResults(form, box, tabs, year)
                when (form) {
                    ResultsForm.SCHOOL -> openOnce(RoadmapActivity::class.java)
                    ResultsForm.TARGET -> openOnce(MeritLabActivity::class.java)
                    ResultsForm.ACTUAL -> openOnce(ExploreActivity::class.java)
                }
            }
            null
        }
    }

    // ---- After a certificate, pre-university or diploma ----

    /**
     * M / Profil akademik · Lepasan STPM / Matrikulasi / Asasi / A-Level, · Diploma and · Lepasan Sijil: the
     * qualification's results (which fields depend on the qualification, as on the website), then the basic SPM.
     */
    private fun showHigher(form: AcademicForm) {
        val level = choice?.level
        val qualification = choice?.qualification ?: level?.qualifications?.firstOrNull() ?: Qualification.STPM
        when (form) {
            AcademicForm.DIPLOMA -> heading(R.string.academic_diploma_eyebrow, R.string.academic_diploma_title, R.string.academic_diploma_intro, R.string.academic_diploma_save)
            AcademicForm.CERTIFICATE -> heading(R.string.academic_cert_eyebrow, R.string.academic_cert_title, R.string.academic_cert_intro, R.string.academic_cert_save)
            else -> heading(R.string.academic_preu_eyebrow, R.string.academic_preu_title, R.string.academic_preu_intro, R.string.academic_preu_save)
        }
        level?.qualifications?.takeIf { it.size > 1 }?.let { add(qualificationChips(it, qualification)) }
        val box = group()
        add(box)
        val noteText = when (form) {
            AcademicForm.DIPLOMA -> R.string.academic_diploma_note
            AcademicForm.CERTIFICATE -> R.string.academic_cert_note
            else -> R.string.academic_preu_note
        }
        add(note(getString(noteText), caution = form != AcademicForm.PRE_U))
        loadHigher(form, qualification, box)
    }

    private fun loadHigher(form: AcademicForm, qualification: Qualification, box: LinearLayout): Unit =
        loadInto(box, retry = { loadHigher(form, qualification, box) }) {
            val q = qualification.apiValue
            val all = CatalogueApi.subjects()
            val fields = if (hasProgramme(q)) CatalogueApi.reference().fields else emptyList()
            val record = ProfileApi.currentRecord(q, "actual", null)
            val spm = ProfileApi.currentRecord("spm", "actual", null)
            showHigherForm(form, qualification, box, all.filter { it.qualification == q }, fields, record, spm, all.filter { it.qualification == "spm" })
        }

    private fun showHigherForm(
        form: AcademicForm, qualification: Qualification, box: LinearLayout,
        subjects: List<Subject>, fields: List<Field>, record: AcademicRecord?, spm: AcademicRecord?, spmSubjects: List<Subject>,
    ) {
        box.removeAllViews()
        val q = qualification.apiValue
        val saved = record?.details ?: HigherDetails()
        val english = inEnglish
        val name: (Subject) -> String = { it.label(english) }

        var examYear = record?.examYear
        add(yearField(R.string.higher_year, examYear) { examYear = it }, box)

        var level = saved.qualificationLevel
        qualificationLevelsFor(q)?.let { levels ->
            val options = listOf(getString(R.string.field_choose)) + levels.map { levelName(q, it) }
            add(dropdown(R.string.higher_level, options, levels.indexOf(level) + 1) { i -> level = levels.getOrNull(i - 1) }, box)
        }

        var fieldId = saved.fieldId
        var customField = saved.customFieldName
        var programme: EditText? = null
        if (hasProgramme(q)) {
            val sorted = fields.sortedBy { it.label(english) }
            val (fieldLabel, programmeLabel) = when (form) {
                AcademicForm.DIPLOMA -> R.string.academic_diploma_field to R.string.academic_diploma_programme
                else -> R.string.academic_cert_field to R.string.academic_cert_programme
            }
            add(combobox(fieldLabel, sorted.map { it.label(english) }, sorted.indexOfFirst { it.id == fieldId }.takeIf { it >= 0 }, customField) { i ->
                fieldId = i?.let { sorted[it].id }
                customField = null
            }, box)
            val field = textField(programmeLabel, saved.programmeName.orEmpty(), InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
            programme = field.findViewById(R.id.value)
            add(field, box)
        }

        var cgpa: EditText? = null
        var muet = saved.muetBand
        val muetOptions = listOf(getString(R.string.academic_muet_none)) + MUET_BANDS.map(::bandName)
        val muetField = dropdown(R.string.academic_muet, muetOptions, MUET_BANDS.indexOf(muet) + 1) { i -> muet = MUET_BANDS.getOrNull(i - 1) }
        if (hasCgpa(q)) {
            val label = if (form == AcademicForm.PRE_U) R.string.academic_pngk else R.string.academic_cgpa
            val field = textField(label, saved.cgpa?.let(::gpaText).orEmpty(), InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL)
            cgpa = field.findViewById<EditText>(R.id.value).apply { hint = getString(R.string.higher_cgpa_hint) }
            add(pair(field, muetField), box)
        } else {
            add(muetField, box)
        }

        val semesters = mutableListOf<EditText>()
        if (hasSemesters(q)) add(semesterCard(q, saved.semesterGpas.orEmpty(), semesters), box)

        // Subject grades: required for STPM and A-Level, optional for matriculation and foundation.
        var stream = saved.stream
        var lines = mutableListOf<ResultLine>()
        val grades = HIGHER_GRADES[q]
        if (grades != null) {
            val cardSlot = group()
            fun showCard() {
                cardSlot.removeAllViews()
                val typeName = if (qualification == Qualification.A_LEVEL) getString(R.string.academic_preu_a_level) else getString(qualification.label)
                val hint = getString(if (requiresSubjects(q)) R.string.higher_subjects_hint else R.string.higher_subjects_optional_hint)
                add(resultsCard(getString(R.string.academic_preu_grades, typeName), hint, record?.confirmed == true, grades, subjects, lines, name), cardSlot)
            }
            val current = record?.subjects?.let { sortRows(it, subjects, name) }
            lines = when {
                current != null && q == "matriculation" && stream != null -> rowsForStream(stream!!, subjects, current).toLines()
                current != null -> current.toLines()
                else -> startingRows(subjects, name).toLines()
            }
            if (q == "matriculation") {
                val streams = MATRICULATION_STREAMS.keys.toList()
                val options = listOf(getString(R.string.field_choose)) + streams.map(::streamName)
                add(dropdown(R.string.higher_stream, options, streams.indexOf(stream) + 1) { i ->
                    stream = streams.getOrNull(i - 1)
                    stream?.let { lines = rowsForStream(it, subjects, lines.map(ResultLine::toGrade)).toLines() }
                    showCard()
                }, box)
            }
            add(cardSlot, box)
            showCard()
        }

        add(basicSpmCard(spm, spmSubjects, name), box)

        onSave {
            val input = HigherInput(
                qualification = q, examYear = examYear, cgpa = cgpa?.text?.toString().orEmpty(), muetBand = muet,
                stream = stream, level = level, fieldId = fieldId, customFieldName = customField, necCode = saved.necCode,
                programmeName = programme?.text?.toString().orEmpty(), semesters = semesters.map { it.text.toString() },
                rows = lines.map(ResultLine::toGrade),
            )
            val (body, problem) = input.check()
            if (body == null) return@onSave problem
            save(body) {
                loadHigher(form, qualification, box)
                openOnce(ExploreActivity::class.java)
            }
            null
        }
    }

    /** Semester GPAs (matriculation, foundation): two to start, "+ Tambah semester" up to eight. */
    private fun semesterCard(q: String, saved: List<Double?>, fields: MutableList<EditText>): View {
        val card = layoutInflater.inflate(R.layout.item_subject_card, blocks, false)
        card.findViewById<TextView>(R.id.card_title).setText(R.string.higher_semesters_title)
        card.findViewById<TextView>(R.id.card_hint).setText(if (q == "matriculation") R.string.higher_semesters_hint_matriculation else R.string.higher_semesters_hint_foundation)
        val rows = card.findViewById<LinearLayout>(R.id.rows)
        val add = card.findViewById<TextView>(R.id.button_add)
        card.findViewById<View>(R.id.add_hint).isVisible = false
        add.setText(R.string.higher_semester_add)
        fun addSemester(value: Double?) {
            val field = layoutInflater.inflate(R.layout.item_field_text, rows, false)
            field.findViewById<TextView>(R.id.label).text = getString(R.string.higher_semester_n, fields.size + 1)
            val edit = field.findViewById<EditText>(R.id.value).apply {
                setText(value?.let(::gpaText).orEmpty())
                inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
                hint = getString(R.string.higher_cgpa_hint)
            }
            fields.add(edit)
            add(field, rows)
            add.isVisible = fields.size < MAX_SEMESTERS
        }
        (0 until maxOf(2, saved.size)).forEach { addSemester(saved.getOrNull(it)) }
        add.setOnClickListener { addSemester(null) }
        return card
    }

    /** The basic SPM results most programmes also check: what is saved, and a button to enter or change them. */
    private fun basicSpmCard(spm: AcademicRecord?, subjects: List<Subject>, name: (Subject) -> String): View {
        val card = layoutInflater.inflate(R.layout.item_chip_card, blocks, false)
        card.findViewById<TextView>(R.id.card_title).setText(R.string.academic_spm_base)
        card.findViewById<TextView>(R.id.card_hint).text =
            if (spm == null || spm.subjects.isEmpty()) getString(R.string.higher_spm_none) else getString(R.string.academic_spm_base_hint)
        val chips = card.findViewById<ChipGroup>(R.id.chips)
        val byId = subjects.associateBy { it.id }
        spm?.subjects?.let { sortRows(it, subjects, name) }?.forEach { row ->
            val chip = layoutInflater.inflate(R.layout.item_chip, chips, false) as TextView
            chip.text = getString(R.string.higher_spm_chip, row.customName ?: byId[row.subjectId]?.let(name) ?: getString(R.string.results_unknown_subject), row.grade)
            chip.setBackgroundResource(R.drawable.bg_pill_mint)
            chips.addView(chip)
        }
        chips.isVisible = chips.childCount > 0
        val column = card as LinearLayout
        add(dashedButton(getString(if (spm == null) R.string.higher_spm_enter else R.string.higher_spm_edit)) {
            openOnce(ResultEntryActivity::class.java)
        }, column)
        return card
    }

    private fun levelName(q: String, level: Int) = when {
        q == "dkm" && level == 4 -> getString(R.string.higher_level_dkm)
        q == "dkm" && level == 5 -> getString(R.string.higher_level_dlkm)
        else -> getString(R.string.higher_level_n, level)
    }

    private fun streamName(stream: String) = getString(when (stream) {
        "science_1" -> R.string.stream_matric_science_1
        "science_2" -> R.string.stream_matric_science_2
        "science_3" -> R.string.stream_matric_science_3
        "engineering" -> R.string.stream_matric_engineering
        "accounting" -> R.string.stream_matric_accounting
        else -> R.string.stream_matric_professional_accounting
    })

    private fun bandName(band: Double) =
        if (band > 5) getString(R.string.academic_muet_band_top) else getString(R.string.academic_muet_band, String.format(Locale.ROOT, if (band % 1.0 == 0.0) "%.0f" else "%.1f", band))

    private fun gpaText(value: Double) = String.format(Locale.ROOT, "%.2f", value)

    // ---- Loading and saving ----

    /** Shows the loading line in [box], runs [read], and on failure the note with "Cuba lagi". */
    private fun loadInto(box: LinearLayout, retry: () -> Unit, read: suspend () -> Unit) {
        loadJob?.cancel()
        saveButton().isEnabled = false
        box.removeAllViews()
        box.addView(message(getString(R.string.results_loading)))
        loadJob = lifecycleScope.launch {
            try {
                read()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("AcademicProfile", "Could not load the results", e)
                if (e is ApiException && e.status == 401) {
                    openOnce(SessionExpiredActivity::class.java)
                    return@launch
                }
                box.removeAllViews()
                add(note(getString(if (e is IOException) R.string.results_offline else R.string.results_load_failed), caution = true), box)
                add(dashedButton(getString(R.string.catalogue_retry), retry), box)
            }
        }
    }

    /** Turns the save button on; [attempt] returns what is wrong with the form, or starts saving and returns null. */
    private fun onSave(attempt: () -> RecordProblem?) {
        saveButton().apply {
            isEnabled = true
            setOnClickListener {
                if (saving) return@setOnClickListener
                attempt()?.let { Toast.makeText(this@AcademicProfileActivity, problemText(it), Toast.LENGTH_LONG).show() }
            }
        }
    }

    private fun save(body: RecordSave, then: () -> Unit) {
        saving = true
        val button = saveButton()
        val label = button.text
        button.isEnabled = false
        button.setText(R.string.results_saving)
        lifecycleScope.launch {
            try {
                ProfileApi.me() // creates the profile if the student skipped onboarding
                ProfileApi.saveCurrentRecord(body)
                Toast.makeText(this@AcademicProfileActivity, R.string.results_saved, Toast.LENGTH_SHORT).show()
                then()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("AcademicProfile", "Could not save the results", e)
                button.isEnabled = true
                when {
                    e is IOException -> Toast.makeText(this@AcademicProfileActivity, R.string.results_offline_save, Toast.LENGTH_LONG).show()
                    e is ApiException && e.status == 401 -> openOnce(SessionExpiredActivity::class.java)
                    else -> Toast.makeText(this@AcademicProfileActivity, R.string.results_save_failed, Toast.LENGTH_LONG).show()
                }
            } finally {
                saving = false
                button.text = label
            }
        }
    }

    // ---- Level changes ----

    /** School levels are asked whether SPM results are out; the rest pick their qualification. */
    private fun changeLevel(preselect: Qualification?) {
        val onSaved: (LevelChoice) -> Unit = { show(it) }
        when (choice?.level) {
            EducationLevel.FORM1_3, EducationLevel.FORM4_5, EducationLevel.AFTER_SPM, null -> showLevelUpdateSheet(choice, onSaved)
            else -> showLevelChangeSheet(choice, preselect, onSaved)
        }
    }

    /** The "Tingkatan" field: picking another form saves it as the student's form at once. */
    private fun formField(forms: List<Int>, selected: Int, name: (Int) -> String): View =
        dropdown(R.string.academic_form, forms.map(name), forms.indexOf(selected)) { i ->
            val level = choice?.level?.takeIf { it.asksForm } ?: if (forms.first() == 1) EducationLevel.FORM1_3 else EducationLevel.FORM4_5
            if (forms[i] != choice?.formYear) saveLevel(LevelChoice(level, forms[i], null)) { show(it) }
        }

    /** The qualifications of this level: tapping another one confirms the change of qualification. */
    private fun qualificationChips(types: List<Qualification>, selected: Qualification): View {
        val group = ChipGroup(this).apply {
            chipSpacingHorizontal = dp(6)
            chipSpacingVertical = dp(6)
        }
        for (type in types) {
            val chip = layoutInflater.inflate(R.layout.item_chip_choice, group, false) as TextView
            chip.text = if (type == Qualification.A_LEVEL) getString(R.string.academic_preu_a_level) else getString(type.label)
            chip.isSelected = type == selected
            chip.setOnClickListener { if (type != selected) changeLevel(preselect = type) }
            group.addView(chip)
        }
        return group
    }

    // ---- Building blocks ----

    private fun heading(@StringRes eyebrow: Int, @StringRes title: Int, @StringRes intro: Int, @StringRes save: Int) {
        findViewById<TextView>(R.id.eyebrow).setText(eyebrow)
        findViewById<TextView>(R.id.title).setText(title)
        findViewById<TextView>(R.id.intro).setText(intro)
        saveButton().setText(save)
    }

    private fun problemText(problem: RecordProblem) = when (problem) {
        RecordProblem.NO_SUBJECTS -> R.string.results_problem_no_subjects
        RecordProblem.TOO_MANY -> R.string.results_problem_too_many
        RecordProblem.MISSING_GRADE -> R.string.results_problem_missing_grade
        RecordProblem.YEAR_REQUIRED -> R.string.results_problem_year
        RecordProblem.CGPA_REQUIRED -> R.string.results_problem_cgpa_required
        RecordProblem.CGPA_INVALID -> R.string.results_problem_cgpa_invalid
        RecordProblem.LEVEL_REQUIRED -> R.string.results_problem_level
        RecordProblem.STREAM_REQUIRED -> R.string.results_problem_stream
        RecordProblem.SEMESTER_INVALID -> R.string.results_problem_semester
    }

    private fun saveButton() = findViewById<TextView>(R.id.button_save)

    private fun thisYear() = Calendar.getInstance().get(Calendar.YEAR)

    private fun group() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

    /** Adds a block 16dp below the one before (the design's "Kandungan" gap); the first in a group has none. */
    private fun add(view: View, into: LinearLayout = blocks) {
        val gap = if (into !== blocks && into.isEmpty()) 0 else dp(16)
        into.addView(view)
        view.updateLayoutParams<LinearLayout.LayoutParams> { topMargin = gap }
    }

    private fun message(text: String) = TextView(this).apply {
        this.text = text
        setTextColor(getColor(R.color.muted))
        textSize = 14f
    }

    /** "Cuba lagi" and the like: the dashed full-width button of "+ Tambah subjek". */
    private fun dashedButton(text: String, onClick: () -> Unit) = TextView(this).apply {
        this.text = text
        gravity = Gravity.CENTER
        minHeight = dp(48)
        setPadding(dp(14), dp(14), dp(14), dp(14))
        setBackgroundResource(R.drawable.bg_add_dashed)
        setTextColor(getColor(R.color.navy))
        textSize = 15f
        typeface = ResourcesCompat.getFont(this@AcademicProfileActivity, R.font.outfit_semibold)
        isClickable = true
        isFocusable = true
        setOnClickListener { onClick() }
    }

    /** Two fields side by side, 10dp apart. */
    private fun pair(first: View, second: View): View = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        addView(first, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
        addView(second, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = dp(10) })
    }

    /** A labelled box that opens [options] in a menu; [onPick] gets the index chosen. */
    private fun dropdown(@StringRes label: Int, options: List<String>, selected: Int, onPick: (Int) -> Unit = {}): View {
        val field = layoutInflater.inflate(R.layout.item_field_dropdown, blocks, false)
        val labelText = getString(label)
        field.findViewById<TextView>(R.id.label).text = labelText
        val value = field.findViewById<TextView>(R.id.value)
        fun set(i: Int) {
            value.text = options[i]
            value.contentDescription = "$labelText: ${options[i]}"
        }
        set(selected.coerceIn(options.indices))
        value.setOnClickListener {
            pickFrom(value, options) { i ->
                set(i)
                onPick(i)
            }
        }
        return field
    }

    /** The year of the results: the past six years, or "Pilih tahun". */
    private fun yearField(@StringRes label: Int, selected: Int?, onPick: (Int?) -> Unit): View {
        val years = examYears(thisYear())
        val options = listOf(getString(R.string.results_year_none)) + years.map(Int::toString)
        return dropdown(label, options, years.indexOf(selected) + 1) { i -> onPick(years.getOrNull(i - 1)) }
    }

    private fun textField(@StringRes label: Int, value: String, inputType: Int): View {
        val field = layoutInflater.inflate(R.layout.item_field_text, blocks, false)
        field.findViewById<TextView>(R.id.label).setText(label)
        field.findViewById<EditText>(R.id.value).apply {
            setText(value)
            this.inputType = inputType
        }
        return field
    }

    /** A searchable list (field of study); × empties it. [typed] shows a name saved on the website instead. */
    private fun combobox(@StringRes label: Int, options: List<String>, selected: Int?, typed: String?, onPick: (Int?) -> Unit): View {
        val field = layoutInflater.inflate(R.layout.item_combobox, blocks, false)
        val labelText = getString(label)
        field.findViewById<TextView>(R.id.label).text = labelText
        val box = field.findViewById<View>(R.id.box)
        val value = field.findViewById<TextView>(R.id.value)
        val clear = field.findViewById<View>(R.id.clear)
        clear.contentDescription = getString(R.string.field_clear, labelText)
        fun set(text: String?) {
            value.text = text ?: getString(R.string.field_choose)
            value.setTextColor(getColor(if (text != null) R.color.navy else R.color.muted))
            clear.isVisible = text != null
            box.contentDescription = "$labelText: ${value.text}"
        }
        set(selected?.let(options::get) ?: typed)
        box.setOnClickListener {
            pickFrom(value, options) { i ->
                set(options[i])
                onPick(i)
            }
        }
        clear.setOnClickListener {
            set(null)
            onPick(null)
        }
        return field
    }

    /**
     * A results table: tap a grade (– until chosen), × removes a subject, "+ Tambah subjek" offers the official
     * subjects not on the list yet (compulsory ones first).
     */
    private fun resultsCard(
        title: String, hint: String, saved: Boolean, grades: List<String>,
        subjects: List<Subject>, lines: MutableList<ResultLine>, name: (Subject) -> String,
    ): View {
        val card = layoutInflater.inflate(R.layout.item_subject_card, blocks, false)
        card.findViewById<TextView>(R.id.card_title).text = title
        card.findViewById<TextView>(R.id.card_hint).text =
            getString(R.string.results_card_hint, hint, getString(if (saved) R.string.results_status_saved else R.string.results_status_new))
        val rows = card.findViewById<LinearLayout>(R.id.rows)
        val byId = subjects.associateBy { it.id }

        fun addRow(line: ResultLine) {
            val row = layoutInflater.inflate(R.layout.item_subject_row, rows, false)
            val subject = byId[line.subjectId]
            val label = line.customName ?: subject?.let(name) ?: getString(R.string.results_unknown_subject)
            row.findViewById<TextView>(R.id.name).text = label
            row.findViewById<TextView>(R.id.category).apply {
                val group = subjectGroup(subject)
                isVisible = group != null
                text = group
            }
            gradePicker(row.findViewById(R.id.grade), grades, line.grade, label) { line.grade = it }
            row.findViewById<View>(R.id.target).isVisible = false
            row.findViewById<View>(R.id.remove).apply {
                contentDescription = getString(R.string.subject_remove, label)
                setOnClickListener {
                    lines.remove(line)
                    rows.removeView(row)
                }
            }
            rows.addView(row)
        }
        lines.forEach(::addRow)

        val add = card.findViewById<View>(R.id.button_add)
        add.setOnClickListener {
            if (lines.size >= MAX_SUBJECTS) {
                Toast.makeText(this, R.string.results_problem_too_many, Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            val missing = missingSubjects(subjects, lines, name)
            if (missing.isEmpty()) {
                Toast.makeText(this, R.string.subject_all_added, Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            pickFrom(add, missing.map(name)) { i ->
                val line = ResultLine(missing[i].id, null, "")
                lines.add(line)
                addRow(line)
            }
        }
        return card
    }

    private fun gradePicker(view: TextView, scale: List<String>, grade: String, subject: String, onPick: (String) -> Unit) {
        fun set(g: String) {
            view.text = g.ifEmpty { "–" }
            view.contentDescription = getString(R.string.subject_grade, subject, g.ifEmpty { getString(R.string.results_no_grade) })
        }
        set(grade)
        view.setOnClickListener {
            pickFrom(view, scale) { i ->
                set(scale[i])
                onPick(scale[i])
            }
        }
    }

    /** "i" on light blue for information, "!" on cream for a caution. */
    private fun note(text: String, caution: Boolean): View {
        val note = layoutInflater.inflate(R.layout.item_note, blocks, false)
        note.setBackgroundResource(if (caution) R.drawable.bg_note_cream else R.drawable.bg_note_blue)
        note.findViewById<TextView>(R.id.mark).text = if (caution) "!" else "i"
        note.findViewById<TextView>(R.id.text).text = text
        return note
    }

    private fun pickFrom(anchor: View, options: List<String>, onPick: (Int) -> Unit) {
        PopupMenu(this, anchor).apply {
            options.forEachIndexed { i, option -> menu.add(0, i, i, option) }
            setOnMenuItemClickListener { item ->
                onPick(item.itemId)
                true
            }
            show()
        }
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
}
