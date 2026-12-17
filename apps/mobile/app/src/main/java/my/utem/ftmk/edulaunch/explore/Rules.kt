package my.utem.ftmk.edulaunch.explore

import android.content.Context
import my.utem.ftmk.edulaunch.R
import my.utem.ftmk.edulaunch.data.CheckedRule
import my.utem.ftmk.edulaunch.ui.fill
import my.utem.ftmk.edulaunch.ui.fixed

/** The sentences a checked requirement is told with (apps/web/lib/eligibility/explain.ts). */
class RuleTexts(
    val grade: String,
    val gradeMissing: String,
    val credits: String,
    val cgpa: String,
    val cgpaMissing: String,
    val muet: String,
    val muetMissing: String,
    val fromList: String,
    val otherSubject: String,
    val fieldMet: String,
    val fieldNotMet: String,
    val fieldOther: String,
    val fieldUnknown: String,
)

/** One checked requirement in the reader's language: "Matematik: perlu B, anda C+". [names] is subject id to name. */
fun explainRule(rule: CheckedRule, names: Map<String, String>, t: RuleTexts): String {
    val missing = rule.actual == null
    fun number(value: String?, digits: Int) = value?.toDoubleOrNull()?.fixed(digits) ?: value
    return when (rule.type) {
        "min_credits" -> t.credits.fill("required" to rule.required, "actual" to (rule.actual ?: 0))
        "subjects_from_list" -> t.fromList.fill(
            "required" to rule.required, "grade" to rule.minGrade,
            "subjects" to rule.subjectIds.joinToString(", ") { names[it] ?: t.otherSubject }, "actual" to (rule.actual ?: 0),
        )
        "min_cgpa" -> (if (missing) t.cgpaMissing else t.cgpa).fill("required" to number(rule.required, 2), "actual" to number(rule.actual, 2))
        "min_muet" -> (if (missing) t.muetMissing else t.muet).fill("required" to number(rule.required, 1), "actual" to number(rule.actual, 1))
        // Passed or not on the NEC field; otherwise the broad field differs, or it is left for the student to confirm.
        "related_field" -> when {
            rule.unknown -> t.fieldUnknown
            missing -> t.fieldOther
            else -> (if (rule.passed) t.fieldMet else t.fieldNotMet).fill("code" to rule.actual)
        }
        else -> (if (missing) t.gradeMissing else t.grade)
            .fill("subject" to (names[rule.subjectId] ?: t.otherSubject), "required" to rule.required, "actual" to rule.actual)
    }
}

/** Full sentences, for the eligibility check. */
internal fun Context.checkTexts() = RuleTexts(
    getString(R.string.elig_grade), getString(R.string.elig_grade_missing), getString(R.string.elig_credits), getString(R.string.elig_cgpa),
    getString(R.string.elig_cgpa_missing), getString(R.string.elig_muet), getString(R.string.elig_muet_missing), getString(R.string.elig_from_list),
    getString(R.string.elig_other_subject), getString(R.string.elig_field_met), getString(R.string.elig_field_not_met),
    getString(R.string.elig_field_other), getString(R.string.elig_field_unknown),
)

/** A few words for what is met ("Fizik A"), for chips on recommendation cards. */
internal fun Context.metChipTexts() = RuleTexts(
    getString(R.string.rec_rules_chip_met_grade), getString(R.string.rec_rules_chip_met_grade_missing), getString(R.string.rec_rules_chip_met_credits),
    getString(R.string.rec_rules_chip_met_cgpa), getString(R.string.rec_rules_chip_met_cgpa_missing), getString(R.string.rec_rules_chip_met_muet),
    getString(R.string.rec_rules_chip_met_muet_missing), getString(R.string.rec_rules_chip_met_from_list), getString(R.string.rec_rules_chip_met_other_subject),
    getString(R.string.rec_rules_chip_met_field_met), getString(R.string.rec_rules_chip_met_field_not_met),
    getString(R.string.rec_rules_chip_met_field_other), getString(R.string.rec_rules_chip_met_field_unknown),
)

/** A few words for what is missing ("Biologi: perlu A-, anda B"), for chips on recommendation cards. */
internal fun Context.unmetChipTexts() = RuleTexts(
    getString(R.string.rec_rules_chip_unmet_grade), getString(R.string.rec_rules_chip_unmet_grade_missing), getString(R.string.rec_rules_chip_unmet_credits),
    getString(R.string.rec_rules_chip_unmet_cgpa), getString(R.string.rec_rules_chip_unmet_cgpa_missing), getString(R.string.rec_rules_chip_unmet_muet),
    getString(R.string.rec_rules_chip_unmet_muet_missing), getString(R.string.rec_rules_chip_unmet_from_list), getString(R.string.rec_rules_chip_unmet_other_subject),
    getString(R.string.rec_rules_chip_unmet_field_met), getString(R.string.rec_rules_chip_unmet_field_not_met),
    getString(R.string.rec_rules_chip_unmet_field_other), getString(R.string.rec_rules_chip_unmet_field_unknown),
)
