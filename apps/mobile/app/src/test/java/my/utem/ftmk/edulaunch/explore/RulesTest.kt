package my.utem.ftmk.edulaunch.explore

import my.utem.ftmk.edulaunch.data.CheckedRule
import org.junit.Assert.assertEquals
import org.junit.Test

/** The same cases as the website's explain rules. */
class RulesTest {
    private val texts = RuleTexts(
        "{subject}: {required} needed, you have {actual}", "{subject}: {required} needed, not in your results", "{required} credits, you have {actual}",
        "CGPA {required}, you have {actual}", "CGPA {required}, not entered", "MUET {required}, you have {actual}", "MUET {required}, not entered",
        "{grade} in {required} from {subjects} (you have {actual})", "Subject", "Field {code} accepted", "Field {code} not accepted", "Other field", "Confirm field",
    )
    private val names = mapOf("m" to "Mathematics", "p" to "Physics")
    private fun say(rule: CheckedRule) = explainRule(rule, names, texts)

    @Test
    fun `tells each kind of requirement with what the student has`() {
        assertEquals("Mathematics: B needed, you have C+", say(CheckedRule("min_grade", "m", "B", "C+")))
        assertEquals("Physics: C needed, not in your results", say(CheckedRule("key_subject", "p", "C")))
        assertEquals("Subject: C needed, not in your results", say(CheckedRule("min_grade", "unknown", "C")))
        assertEquals("5 credits, you have 0", say(CheckedRule("min_credits", required = "5")))
        assertEquals("CGPA 2.50, you have 3.00", say(CheckedRule("min_cgpa", required = "2.5", actual = "3")))
        assertEquals("MUET 3.0, not entered", say(CheckedRule("min_muet", required = "3")))
        assertEquals("C in 2 from Mathematics, Physics (you have 1)", say(CheckedRule("subjects_from_list", required = "2", actual = "1", minGrade = "C", subjectIds = listOf("m", "p"))))
    }

    @Test
    fun `tells a related field as accepted, refused or left to confirm`() {
        assertEquals("Field 0613 accepted", say(CheckedRule("related_field", actual = "0613", passed = true)))
        assertEquals("Field 0613 not accepted", say(CheckedRule("related_field", actual = "0613")))
        assertEquals("Other field", say(CheckedRule("related_field")))
        assertEquals("Confirm field", say(CheckedRule("related_field", unknown = true)))
    }
}
