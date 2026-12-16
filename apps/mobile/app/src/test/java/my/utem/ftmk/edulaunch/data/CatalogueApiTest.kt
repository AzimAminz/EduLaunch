package my.utem.ftmk.edulaunch.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Answers as the catalogue service gives them (taken from the local gateway). */
class CatalogueApiTest {
    @Test
    fun `reads a page of programmes`() {
        val page = parseProgrammePage(
            """{"items":[{"id":"089d95f8-4f56-574a-9943-556c4c14e97d","institutionId":"1e358fe1-29e2-51ea-9bf0-4b8950e47c39",
            "name":"Diploma Kejuruteraan Elektrik","studyLevel":"diploma","durationSemesters":6,"fieldIds":["896f43cc-bfd3-5756-afe1-b0bf98ac27a1"],
            "necCode":"0713","entryRoutes":["spm"],"averageMerit":{"intakeYear":2025,"value":81.9}}],"total":14,"page":1,"pageSize":2}""",
        )
        val p = page.items.single()
        assertEquals("Diploma Kejuruteraan Elektrik", p.name)
        assertEquals("diploma", p.studyLevel)
        assertEquals(6, p.durationSemesters)
        assertEquals(listOf("spm"), p.entryRoutes)
        assertEquals(AverageMerit(2025, 81.9), p.averageMerit)
        assertTrue(page.hasMore)
    }

    @Test
    fun `a form 4 stream has no institution, duration or merit`() {
        val page = parseProgrammePage(
            """{"items":[{"id":"09aa7ba5-4fda-583d-9f42-a4acea69eed0","institutionId":null,"name":"Aliran Kolej Vokasional","studyLevel":"form4_stream",
            "durationSemesters":null,"fieldIds":[],"necCode":null,"entryRoutes":[],"averageMerit":null}],"total":1,"page":1,"pageSize":20}""",
        )
        val p = page.items.single()
        assertNull(p.institutionId)
        assertNull(p.durationSemesters)
        assertNull(p.averageMerit)
        assertFalse(page.hasMore)
    }

    @Test
    fun `reads the approved details`() {
        val (p, d) = parseProgrammeDetail(
            """{"id":"089d95f8-4f56-574a-9943-556c4c14e97d","institutionId":null,"name":"Diploma Kejuruteraan Elektrik","studyLevel":"diploma",
            "durationSemesters":6,"fieldIds":[],"necCode":null,"entryRoutes":[],"averageMerit":null,
            "details":{"programCode":"DKE","internalCode":null,"faculty":"Jabatan Elektrik","necCode":"0713","studyMode":"conventional",
            "campuses":["Kampus Utama"],"hasInterview":false,"isStem":true,"isTvet":true,"bumiputeraOnly":false,"jointDegree":false,
            "feeder":false,"careers":["Juruteknik elektrik"],"fees":null,"note":null,"sourceUrl":"https://example.edu.my"}}""",
        )
        assertEquals("Diploma Kejuruteraan Elektrik", p.name)
        assertEquals("DKE", d.programCode)
        assertNull(d.internalCode)
        assertEquals("conventional", d.studyMode)
        assertEquals(listOf("Kampus Utama"), d.campuses)
        assertTrue(d.isStem && d.isTvet)
        assertFalse(d.hasInterview)
        assertEquals(listOf("Juruteknik elektrik"), d.careers)
    }

    @Test
    fun `requirement sentences come once each, in order, and sample ones are marked`() {
        val requirements = parseRequirements(
            """[{"requirementId":"4ea81dfe-a60d-5b04-8c7f-f1da0ba848c2","programId":"089d95f8-4f56-574a-9943-556c4c14e97d","entryRoute":"spm","versionNo":1,
            "sourceCategory":null,"rules":[
            {"orGroup":3,"position":0,"officialText":"[Contoh] Kepujian dalam Fizik atau Sains."},
            {"orGroup":1,"position":0,"officialText":"[Contoh] Kepujian dalam Bahasa Melayu."},
            {"orGroup":3,"position":1,"officialText":"[Contoh] Kepujian dalam Fizik atau Sains."},
            {"orGroup":2,"position":0,"officialText":null}]}]""",
        )
        val r = requirements.single()
        assertEquals("spm", r.entryRoute)
        assertEquals(listOf("[Contoh] Kepujian dalam Bahasa Melayu.", "[Contoh] Kepujian dalam Fizik atau Sains."), r.lines)
        assertTrue(r.isSample)
        assertEquals("Kepujian dalam Bahasa Melayu.", r.lines.first().withoutSampleMark())
        assertEquals("At least grade B in Mathematics.", "[Example] At least grade B in Mathematics.".withoutSampleMark())
    }

    @Test
    fun `only BM to English translations are kept`() {
        val translations = parseTranslations(
            """[{"source":"Diploma Sains Komputer","sourceLanguage":"ms","translated":"Diploma in Computer Science"},
            {"source":"Bachelor of Science","sourceLanguage":"en","translated":"Ijazah Sarjana Muda Sains"}]""",
        )
        assertEquals(mapOf("Diploma Sains Komputer" to "Diploma in Computer Science"), translations)
    }

    @Test
    fun `fields show their English name when there is one`() {
        val fields = parseFields("""[{"id":"896f43cc-bfd3-5756-afe1-b0bf98ac27a1","parentId":null,"name":"Kejuruteraan","nameEn":"Engineering"},
            {"id":"2c6da315-af33-5367-a475-6cfa0a35f325","name":"Pertanian","nameEn":null}]""")
        assertEquals("Engineering", fields[0].label(english = true))
        assertEquals("Kejuruteraan", fields[0].label(english = false))
        assertEquals("Pertanian", fields[1].label(english = true))
    }

    @Test
    fun `the filter becomes the gateway's query`() {
        assertEquals("page=1&pageSize=20", ProgrammeFilter().toQuery(1, 20))
        assertEquals(
            "page=2&pageSize=20&q=Sains%20Komputer&fieldId=f1&studyLevel=diploma",
            ProgrammeFilter(query = "  Sains Komputer ", fieldId = "f1", studyLevel = "diploma").toQuery(2, 20),
        )
        assertTrue(ProgrammeFilter(query = "  ").isEmpty)
    }
}
