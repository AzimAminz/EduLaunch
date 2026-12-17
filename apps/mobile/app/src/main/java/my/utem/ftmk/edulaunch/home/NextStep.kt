package my.utem.ftmk.edulaunch.home

import my.utem.ftmk.edulaunch.onboarding.EducationLevel

/** What the home asks for next (apps/web/lib/home/next-step.ts). */
enum class NextStep { LEVEL, RESULTS, SPM, INTEREST, SAVE }

/**
 * The one step that unlocks the most: an education level, then results (and, after pre-university or a certificate,
 * SPM too) since eligibility and merit rest on them, then the interest test, then keeping a few programmes to follow.
 * Form 1–3 choose a stream by interests, so their test comes before school results. Null when everything is in.
 */
fun nextStep(level: EducationLevel?, hasResults: Boolean, spmMissing: Boolean, interestDone: Boolean, savedCount: Int, recommendationCount: Int): NextStep? {
    if (level == null) return NextStep.LEVEL
    val interest = NextStep.INTEREST.takeIf { !interestDone }
    val results = NextStep.RESULTS.takeIf { !hasResults }
    val order = if (level == EducationLevel.FORM1_3) listOf(interest, results) else listOf(results, NextStep.SPM.takeIf { spmMissing }, interest)
    return order.firstNotNullOfOrNull { it } ?: NextStep.SAVE.takeIf { savedCount == 0 && recommendationCount > 0 }
}
