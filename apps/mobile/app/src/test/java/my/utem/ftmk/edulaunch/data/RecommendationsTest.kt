package my.utem.ftmk.edulaunch.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RecommendationsTest {
    @Test
    fun `reads each answer of the eligibility check`() {
        assertEquals(EligibilityAnswer.NoRequirement, parseEligibility("""{"state":"no_requirement"}"""))
        assertEquals(EligibilityAnswer.NoRoute(listOf("stpm", "diploma")), parseEligibility("""{"state":"no_route","routes":["stpm","diploma"]}"""))
        assertEquals(EligibilityAnswer.NoResults("spm", missingCgpa = false), parseEligibility("""{"state":"no_results","entryRoute":"spm"}"""))
        assertEquals(EligibilityAnswer.NoResults("diploma", missingCgpa = true), parseEligibility("""{"state":"no_results","entryRoute":"diploma","missing":"cgpa"}"""))
    }

    @Test
    fun `reads a checked programme with its rules and the grades to reach`() {
        val answer = parseEligibility(
            """{"state":"checked","entryRoute":"spm","status":"almost","isTargetBased":true,
            "groups":[{"passed":false,"rules":[{"type":"min_grade","subjectId":"m","required":"B","actual":"C+","passed":false}]},
                      {"passed":true,"rules":[{"type":"min_credits","subjectId":null,"required":5,"actual":7,"passed":true}]}],
            "toConfirm":["[Contoh] Temu duga"],"improve":[{"subjectId":"m","from":"C+","to":"B"}],"grades":[{"subjectId":"m","grade":"C+","scale":"spm"}]}""",
        ) as EligibilityAnswer.Checked
        assertEquals(Eligibility.ALMOST, answer.status)
        assertTrue(answer.isTargetBased)
        assertEquals("5" to "7", answer.groups[1].rules.single().let { it.required to it.actual })
        assertEquals(listOf(GradeChange("m", "C+", "B")), answer.improve)
        assertEquals(listOf(CheckedGrade("m", "C+", "spm")), answer.grades)
        // Null says raising grades is not enough; it must not turn into an empty list.
        assertNull((parseEligibility("""{"state":"checked","entryRoute":"spm","status":"not_yet","isTargetBased":false,"groups":[],"toConfirm":[],"improve":null,"grades":[]}""") as EligibilityAnswer.Checked).improve)
    }

    @Test
    fun `shows other ways in only when some were found`() {
        assertNull(parsePathways("""{"state":"eligible"}"""))
        assertNull(parsePathways("""{"state":"no_results"}"""))
        val found = parsePathways(
            """{"state":"found","steps":[{"route":"stpm","options":[]},{"route":"diploma","options":[{"programId":"d","name":"Diploma IT","institutionId":null,"studyLevel":"diploma","necCode":null,"status":"almost","sameInstitution":false}]}],"similar":[]}""",
        )!!
        assertEquals(listOf("stpm", "diploma"), found.steps.map { it.route })
        assertEquals(PathwayOption("d", "Diploma IT", null, "diploma", Eligibility.ALMOST), found.steps[1].options.single())
    }

    private fun item(id: String, score: Int, eligibility: Eligibility = Eligibility.ELIGIBLE, top: Boolean = false, average: Double? = null, fit: Double? = null) = Recommendation(
        id, id, eligibility, score, top, false, null, "diploma", 6, listOf("spm"), average?.let { AverageMerit(2025, it) },
        fit?.let { InterestMatch(it, Level.HIGH, emptyList(), null, null) }, null, emptyList(), emptyList(), emptyList(),
    )

    @Test
    fun `reads the list with what each suggestion rests on`() {
        val list = parseRecommendations(
            """{"items":[{"programId":"p","programName":"Asasi Kejuruteraan","eligibility":"eligible","score":82,"isTopMatch":true,"isTargetBased":false,
            "details":{"institutionId":"u","studyLevel":"foundation","durationSemesters":2,"entryRoute":"spm","entryRoutes":["spm"],"averageMerit":{"intakeYear":2025,"value":85.2},
            "interest":{"fit":0.8,"level":"high","sharedTypes":["I","R"],"fieldId":"f","specialisation":"software"},
            "continuity":{"score":0.5,"level":"medium","fieldMatch":null,"textSimilarity":0.75,"qualification":"diploma","name":"Diploma IT"},
            "met":[{"type":"min_credits","subjectId":null,"required":5,"actual":7,"passed":true}],"unmet":[[{"type":"min_muet","subjectId":null,"required":3,"actual":null,"passed":false}]],"toConfirm":["x"]}}],
            "generatedAt":"2026-12-17T03:20:11.000Z","needsAlternativePathways":true}""",
        )
        val r = list.items.single()
        assertEquals(Level.HIGH, r.match)
        assertEquals(listOf('I', 'R'), r.interest?.sharedTypes)
        assertEquals("related", r.continuity?.shownMatch)
        assertEquals(AverageMerit(2025, 85.2), r.averageMerit)
        assertEquals("3" to null, r.unmet.single().single().let { it.required to it.actual })
        assertTrue(list.needsAlternatives)
        assertEquals(RecommendationList(emptyList(), null, true), parseRecommendations("""{"items":[],"generatedAt":null,"needsAlternativePathways":true}"""))
    }

    @Test
    fun `sorts by what the student asks, ties by score`() {
        val items = listOf(item("b", 70, average = 80.0, fit = 0.2), item("a", 90, average = 95.0, fit = 0.2), item("c", 60, fit = 0.9))
        val merit = StudentMerit(MeritMode.SPM, 88.0)
        fun order(sort: RecommendationSort) = items.sortedFor(sort, merit).joinToString("") { it.programmeId }
        assertEquals("abc", order(RecommendationSort.MATCH))
        assertEquals("cab", order(RecommendationSort.INTEREST))
        assertEquals("bac", order(RecommendationSort.CHANCE)) // 8 above, 7 below, no average
        assertEquals("abc", order(RecommendationSort.NAME))
    }

    @Test
    fun `never puts a programme the student cannot enter on top`() {
        val notYet = item("n", 95, Eligibility.NOT_YET, top = true)
        val almost = item("l", 60, Eligibility.ALMOST)
        assertNull(listOf(notYet).topMatch())
        assertEquals("l", listOf(notYet, almost).topMatch()?.programmeId)
        assertEquals("t", listOf(notYet, almost, item("e", 90), item("t", 80, top = true)).topMatch()?.programmeId)
    }

    @Test
    fun `reads saved programmes newest first and the interest test`() {
        val saved = parseSavedProgrammes("""[{"studentId":"s","programId":"old","savedAt":"2026-12-01T00:00:00.000Z"},{"studentId":"s","programId":"new","savedAt":"2026-12-17T00:00:00.000Z"}]""")
        assertEquals(listOf("new", "old"), saved.map { it.programmeId })
        assertEquals(Interests(listOf('I', 'R', 'C'), 1, 2), parseInterests("""{"questions":[{},{}],"answers":{"q1":4},"result":{"code":"IRC","scores":{}}}"""))
        assertEquals(false, parseInterests("""{"questions":[{}],"answers":{},"result":null}""").done)
    }

    @Test
    fun `reads the service's error code`() {
        assertEquals(TOO_MANY_SAVED, errorCode("""{"code":"too_many_saved","message":"…"}"""))
        assertNull(errorCode("<html>Bad gateway</html>"))
    }

    @Test
    fun `compares the newest three saved programmes unless others are picked`() {
        val saved = listOf("a", "b", "c", "d")
        assertEquals(listOf("a", "b", "c"), pickCompared(null, saved))
        assertEquals(listOf("d", "b"), pickCompared(listOf("d", "b", "d", "gone"), saved))
        assertTrue(differs(listOf("Ya", "Tidak")))
        assertTrue(!differs(listOf("UTeM", "utem", null)))
        assertTrue(!differs(listOf("UTeM", null, "")))
    }
}
