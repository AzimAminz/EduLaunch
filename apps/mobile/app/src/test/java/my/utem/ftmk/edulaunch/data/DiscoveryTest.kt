package my.utem.ftmk.edulaunch.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DiscoveryTest {
    private val test = """{"questions":[{"id":"a","text":"Membina kabinet","textEn":"Build cabinets"},{"id":"b","text":"Mengkaji sel","textEn":null},{"id":"c","text":"Melukis","textEn":"Draw"}],
        "answers":{"a":4,"c":0},"result":{"scores":{"R":18,"I":12,"A":12,"S":3,"E":0,"C":7},"code":"RIA","completedAt":"2026-12-10T02:00:00.000Z"},
        "answeredSinceResult":2,"progress":{"current":1,"flags":["c"]}}"""

    @Test
    fun `reads the interest test with answers, progress and the last result`() {
        val t = parseInterestTest(test)
        assertEquals(3, t.questions.size)
        assertEquals("Build cabinets", t.questions[0].label(english = true))
        assertEquals("Mengkaji sel", t.questions[1].label(english = true)) // no English text: the Malay one
        assertEquals(mapOf("a" to 4, "c" to 0), t.answers)
        assertEquals(2, t.answered)
        assertFalse(t.allAnswered)
        assertEquals(1, t.current)
        assertEquals(listOf("c"), t.flags)
        assertEquals(2, t.answeredSinceResult)
        assertEquals(listOf('R', 'I', 'A'), t.result!!.top)
    }

    @Test
    fun `orders all six types by score, ties in hexagon order`() {
        val r = parseInterestTest(test).result!!
        assertEquals(listOf('R', 'I', 'A', 'C', 'S', 'E'), r.ordered)
    }

    @Test
    fun `a test without a result or questions`() {
        val t = parseInterestTest("""{"questions":[],"answers":{},"result":null}""")
        assertNull(t.result)
        assertFalse(t.allAnswered)
        assertEquals(0, t.current)
        assertNull(parseInterestTest("""{"questions":[],"answers":{},"result":{"scores":{},"code":""}}""").result)
    }

    @Test
    fun `finds the next question without an answer, wrapping round`() {
        val t = parseInterestTest(test)
        assertEquals(1, t.nextOpen(0))
        assertEquals(1, t.nextOpen(2)) // wraps past the end
        assertNull(t.nextOpen(0, mapOf("a" to 1, "b" to 2, "c" to 3)))
    }

    @Test
    fun `sends one answer and the place the student is at`() {
        assertEquals("""{"answers":[{"questionId":"a","answer":3}]}""", interestAnswerBody("a", 3).toString())
        assertEquals("""{"current":4,"flags":["x","y"]}""", interestProgressBody(4, listOf("x", "y")).toString())
    }

    @Test
    fun `reads activities, one activity's steps and the attempts`() {
        val list = parseActivities("""[{"id":"1","fieldId":"f","title":"Teka-teki logik","titleEn":"Logic puzzle","type":"puzzle","summary":null,"summaryEn":null,"minutes":5,"fieldName":"Komputer","fieldNameEn":"Computing"}]""")
        assertEquals("Logic puzzle", list.single().title(english = true))
        assertEquals("Komputer", list.single().field(english = false))
        assertEquals(5, list.single().minutes)
        val detail = parseActivity(
            """{"id":"1","fieldId":"f","title":"T","titleEn":null,"type":"puzzle","summary":null,"summaryEn":null,"minutes":null,"fieldName":"K","fieldNameEn":null,
            "content":{"intro":{"ms":"Mula","en":"Start"},"steps":[{"prompt":{"ms":"Soalan","en":"Question"},"options":[{"ms":"A","en":"A"},{"ms":"B","en":"B"}],"answer":1,"explain":{"ms":"Sebab","en":"Because"}}],"outro":{"ms":"Tamat","en":"End"}}}""",
        )
        assertEquals("Start", detail.intro.pick(english = true))
        assertEquals(1, detail.steps.single().answer)
        assertEquals(2, detail.steps.single().options.size)
        val attempts = parseActivityAttempts("""[{"activityId":"1","enjoymentRating":4,"reflection":null,"completedAt":"2026-12-01T00:00:00Z"}]""")
        assertEquals(4, attempts.single().rating)
    }

    @Test
    fun `a rating keeps the note short and sends none when it is empty`() {
        assertEquals("""{"enjoymentRating":5,"reflection":null}""", activityBody(5, "   ").toString())
        assertEquals(500, activityBody(3, "x".repeat(800))["reflection"].toString().trim('"').length)
    }

    @Test
    fun `reads notices and the assistant's answers`() {
        val notices = parseNotices("""[{"id":"n","programId":null,"type":"results_released","message":"SPM out","data":{"exam":"spm","year":2026},"readAt":null,"createdAt":"2026-12-01T00:00:00Z"}]""")
        assertTrue(notices.single().unread)
        assertEquals("spm" to "2026", notices.single().exam to notices.single().year)

        val answered = parseAsk("""{"status":"answered","answer":"Dua tahun [2].","sources":[{"n":2,"kind":"programme","title":"Diploma","url":"/teroka/x","officialUrl":null}]}""")
        assertEquals("Dua tahun [2].", answered.answer)
        assertEquals(2, answered.sources.single().n)
        // An "answered" without text is shown as not found, never as an empty bubble.
        assertEquals("ungrounded", parseAsk("""{"status":"answered","answer":null}""").status)
        assertEquals("eligibility", parseAsk("""{"status":"eligibility","sources":[]}""").status)
        assertEquals("error", parseAsk("""{"status":"something_new"}""").status)
        assertEquals("error", parseAsk("not json").status)
    }

    @Test
    fun `reads the student's questions to the team`() {
        val t = parseTickets("""[{"id":"t","userId":"u","category":"wrong_data","programId":"p","message":"Syarat salah","assignedAdminId":null,"adminReply":"Sudah dibetulkan","status":"closed","closedAt":"2026-12-02T00:00:00Z","createdAt":"2026-12-01T00:00:00Z"}]""").single()
        assertEquals("closed", t.status)
        assertEquals("Sudah dibetulkan", t.reply)
        assertEquals("p", t.programmeId)
    }
}
