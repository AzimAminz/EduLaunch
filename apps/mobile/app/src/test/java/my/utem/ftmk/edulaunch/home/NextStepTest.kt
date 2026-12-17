package my.utem.ftmk.edulaunch.home

import my.utem.ftmk.edulaunch.onboarding.EducationLevel
import org.junit.Assert.assertEquals
import org.junit.Test

/** The same order as the website's next-step.spec.ts. */
class NextStepTest {
    private fun step(level: EducationLevel?, results: Boolean = true, spmMissing: Boolean = false, interest: Boolean = true, saved: Int = 1, list: Int = 5) =
        nextStep(level, results, spmMissing, interest, saved, list)

    @Test
    fun `asks for what unlocks the most first`() {
        assertEquals(NextStep.LEVEL, step(null, results = false))
        assertEquals(NextStep.RESULTS, step(EducationLevel.FORM4_5, results = false, interest = false))
        assertEquals(NextStep.SPM, step(EducationLevel.AFTER_PREU, spmMissing = true, interest = false))
        assertEquals(NextStep.INTEREST, step(EducationLevel.AFTER_SPM, interest = false))
        assertEquals(NextStep.INTEREST, step(EducationLevel.FORM1_3, results = false, interest = false))
        assertEquals(NextStep.SAVE, step(EducationLevel.AFTER_SPM, saved = 0))
        assertEquals(null, step(EducationLevel.AFTER_SPM))
        assertEquals(null, step(EducationLevel.AFTER_SPM, saved = 0, list = 0))
    }
}
