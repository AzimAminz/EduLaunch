# EduLaunch — Roadmap

Version 3.2 · 27 Oct 2026 · current position: **Sprint 5** (Step 9 built, manual check waiting; next: requirement model v2)

**Assumptions:** final-year project over two semesters (about 28 weeks), one to three developers, two-week sprints. Capacity split: about 70% features, 20% testing and clean-up, 10% buffer for surprises.

**Guiding rules (every step must keep these):**
1. Students see only data an admin approved, from official Malaysian sources.
2. AI prepares drafts; a person approves. No LLM writes a student's eligibility, roadmap or careers on the spot.
3. Every requirement, career and pathway shows its source and year.
4. No salary, offer or job guarantee without an official source.
5. Small steps: unit tests first, then a manual check.

**Status labels:** **Done** = built and tested · **In Progress** = part built (usually the back end exists, the screens do not) · **Not Started**.

---

## Status overview

- **Done:** 17 of 31 items (8 Dec 2026), about 65% counting part-built items as half. Project setup, CI, Bahasa Melayu / English, the data model, accounts, the academic profile, programme search, the eligibility engine, the admin catalogue, recommendations, the merit calculator, offer-chance prediction, the result slip reader, the JPT requirement import (rules only), alternative pathways, all education levels and Ask AI.
- **Update 13 Dec 2026:** the interest test with activities, the study roadmap, notifications, the content pipeline, AI extraction and the PWA are now **Done**; evaluation and hardening are **In Progress**. A-Level/IB points stay **Blocked**: no official points table has been found. Left for the team: approving drafts, user tests, the write-up and demo, and staging (last). The counts below are from 8 Dec 2026.
- **In Progress:** 6 items: the real catalogue, requirement model v2, the interest test (activities missing), the study roadmap (after-Diploma branches missing; MASCO careers done), notifications and the content pipeline.
- **On Hold:** 1 item: programmes from each institution.
- **Not Started:** 7 items: staging deployment, AI extraction (not needed for requirement text so far), PWA, prediction v2, evaluation, hardening, and the write-up and demo.
- **Outside the 31 items:** the public website (Step 12) and the Android app screens (PR #9, Rami) are merged into `main`.
- **Must have:** 9 of 10 done; the one left is the real catalogue, because entry requirements are not complete yet.
- **At risk:** real requirement data (Step 11). Programme lists and merit averages now come from ePanduan (Step 9); the site's terms forbid commercial reuse without written consent, so a commercial launch needs JPT's permission.

### Work steps so far

We build in small steps. Each step has unit tests first, then a manual check in [testing/manual-checklist.md](testing/manual-checklist.md).

| Step | What | Status |
|---|---|---|
| 1 | Project setup, one-command bootstrap, CI | **Done** |
| 2 | Integration tests for every service's database code | **Done** |
| 3 | Sample catalogue (3 institutions, 14 programmes, marked "Contoh") and `pnpm db:seed` | **Done** (checked by hand) |
| 4 | Student portal layout, programme directory and programme page, in BM and EN | **Done** (checked by hand) |
| 5 | Accounts: sign up, log in, forgot password, onboarding (education level), log out; every portal page now needs an account; sidebar works on phones and can be collapsed; admins and students kept to their own pages; e-mails in the EduLaunch design | **Done** (checked by hand) |
| 6 | Academic profile: results form per level (school grades, SPM targets, actual SPM), add/remove subjects, save & confirm; profile page with level change | **Done** (checked by hand) |
| 6b | Pre-university and Diploma: qualification type, CGPA, MUET, diploma field, STPM/A-Level grades, basic SPM tab; searchable subjects, typed subjects, school results per year, saved records | **Done** (checked by hand) |
| 7 | Eligibility on screen: "Can I get in?" on the programme page, by entry route (SPM, certificate, STPM, matriculation, diploma), each requirement explained in BM/EN | **Done** (checked by hand) |
| 8 | Admin console: home with today's tasks, task inbox, institutions, programmes (draft → published), requirement wizard by entry route (including SVM, SKM, DVM and DKM routes) | **Done** (accepted; refined as needs come up); **M1 demo** ready |
| 9 | **Programmes found from each institution (institution first):** an admin adds an institution with its official sources (website, programme page, prospectus PDFs, its ePanduan university code) → the system reads that institution's programmes (code, name, level, NEC field, duration, year, merit average) → a "programmes found" list for that institution, which becomes drafts → an admin publishes. Merit averages go to `ADMISSION_STAT`; the 157 NEC codes become the field list. Weekly re-check: new programmes are offered, missing ones are flagged (never archived automatically). Adding a programme by hand stays as a fallback. Reading ePanduan starts only after its terms of use are checked | **Done** (manual check waiting); weekly re-check still manual ("Semak semula") |
| 10 | **Requirement model v2:** general requirements per university and route (Syarat Am), alternative sets (Pilihan A / B), "N credits from a list of subjects", diploma field by NEC code, A-Level/IB points, conditions students confirm themselves, "use for other programmes" | **In progress:** Syarat Am / Khas parts, sections, N subjects from a list, declarations and notes, fill from ePanduan and entry routes per programme (27 Oct 2026); **diploma field by NEC code** and **use for other programmes** (1 Dec 2026, unit-tested; browser check waiting). Left: A-Level/IB points, **blocked** until an official points table is found (13 Dec 2026) |
| 11 | **JPT import, part 2 (requirements):** read each programme's Syarat Am and Syarat Khas, parse with rules first and AI only for what rules cannot read, validate (exact quotes, known subjects, valid grades), create requirement drafts that an admin approves | **Done** (1 Dec 2026, rules only): Syarat Khas is read for accepted programmes (Step 9) and turned into drafts; measured on 456 imported texts, the rules read every condition (950 checkable lines, 223 to confirm, 51 information notes). No AI needed today; see ai-and-cost-plan §5.8 |
| 12 | Public website from Figma: landing, how it works, about, contact, guide/FAQ, privacy and terms | **Done** (22 Nov 2026; checked in the browser) |
| 13 | **Career data and study roadmap:** careers with MASCO code, qualification level and source; after-Diploma branches (work now, degree, professional qualification, work first); "being prepared" state and data-gap tasks; AI drafts for missing fields from whitelisted Malaysian sources, approved by admins | **In progress** (8 Dec 2026): MASCO 2020 from eMASCO loaded (485 unit groups, 2,161 occupations, 5,030 links to NEC fields, KESUMA starting-salary guide for 178 unit groups, critical-occupation label); careers for each programme's field on the programme page and the roadmap. **After-Diploma branches** (work now, continue to a degree, work first) and the **roadmap as a tree** students open one branch at a time, with a detail panel and the plan in three steps (10 Dec 2026). **Data-gap list** for admins (`/admin/data-belum-lengkap`): published programmes without an NEC field, with an NEC code eMASCO links no careers to, without a published requirement or duration, each with a button to fix it; average merit shown as information only (10 Dec 2026). Career drafts done (13 Dec 2026, `/admin/draf-kerjaya`) |

### Changes since v3 (less work for the admin, 15 Dec 2026)
These replace the two-admin rule described in older entries below.

| Change | Detail |
|---|---|
| **One admin, one step** | The review inbox, the second-admin approval and the ordinary admin role are gone. A draft is checked and published by the same admin |
| **Fetch, check, publish** | "Find programmes" on an institution reads ePanduan, then makes the programme and requirement drafts and their translations by itself. For codes shared by many colleges (Politeknik, Kolej Komuniti) the admin still picks |
| **Publish many** | Select all on an institution's Programmes tab or the programme list. The system holds back incomplete programmes and says why |
| **Faster reading** | Three readers side by side (each still waits 4 seconds), the institution filter set once per session, Syarat Khas in groups, texts read in the last 30 days not read again, unfinished reading resumed after a restart |
| **Safer reading** | A run that finds nothing changes nothing; a list closed between intakes keeps its last reading |
| **Careers looked for weekly** | The catalogue service looks once a week for MASCO careers for fields eMASCO links to none (`catalogue.job_run` keeps when); the home page shows a card only for fields nobody has decided |
| **ePanduan looked at weekly** | With `EPANDUAN_WEEKLY_RECHECK=true` the content service reads each institution again when its last read is a week old (a failed read is tried again the next day). The home page shows how many programmes are new, changed or no longer listed, until they are accepted or hidden (`content.import_seen`); something new brings the card back |
| Checked | Unit and integration tests, and the whole flow in a browser against a stand-in for ePanduan. Not yet checked against the real site: on 15 Dec 2026 it listed no programmes at all |

### Changes since v3 (what-if, 7 Dec 2026)
| Change | Detail |
|---|---|
| **Gred yang membawa anda kepada layak** in "Boleh ke saya masuk?" | For a student not eligible yet: the fewest grade raises that would get them in, worked out by trying raises and checking each with the eligibility engine (a raise that meets two lines at once is preferred); across the route's categories, the one needing least. When raising grades cannot help (a subject not taken, a CGPA), it says so |
| **Cuba gred lain** | The student changes any of their grades and checks again; nothing is saved. `POST /api/recommendation/me/eligibility/:programId/what-if` (student), only subjects in their results, grades on that subject's scale |
| "Hampir layak" widened | Also when one grade raised by one step meets every failed line (Bahasa Melayu D to C meets both "C in Bahasa Melayu" and "two credits"); before, two failed lines always meant "belum layak". Applies to the programme page, recommendations and pathways |
| Recommendations page | With fewer than five eligible programmes, a note that the programme pages show the grades to aim for and other routes, with a button to the almost (or not yet) tab |
| Checked | Unit tests; real local catalogue (an SPM leaver with Bahasa Melayu D is told D to C, and with C is eligible; their six diplomas moved from "belum layak" to "hampir layak"); the pages at desktop and phone widths |

### Changes since v3 (alternative pathways, 7 Dec 2026)
| Change | Detail |
|---|---|
| **Laluan lain ke program ini** on the programme page | Shown only to a student who cannot enter yet. Steps: when the programme also takes another route (diploma, matriculation or foundation, certificate, skills), the programmes of that route in a related field that the student can enter now or almost; STPM is named as Form 6 at school. Similar: programmes at the same level in a related field the student can enter |
| How options are chosen | Related field by NEC code (same field, then narrow, then broad) or a shared catalogue field; only programmes with a published requirement, checked by the same engine; eligible first, then the same university, then the closest field; up to five from the service, three on the page |
| Endpoint | `GET /api/recommendation/me/pathways/:programId` (student), answers unavailable, no_results, eligible or found |
| Checked | Unit tests; the real local catalogue (an SPM leaver aiming at a computer science degree is offered UTeM's Diploma Sains Komputer and STPM); the page at desktop and phone widths |
| Left | More options once the drafts are approved (most local diplomas still lack Syarat Khas) |

### Changes since v3 (catalogue data completeness, 1 Dec 2026)
| Change | Detail |
|---|---|
| **Kesempurnaan data** tab on each institution | Every requirement slot (route x group of ePanduan categories with the same text) as published, waiting, draft or missing, whether its Syarat Khas has been read, and the programmes still to see to |
| Bulk fixes | Read Syarat Khas that failed or was never read; create the missing drafts; for requirements published with Syarat Am only, new version drafts with Syarat Khas added (the published version stays until another admin approves) |
| Syarat Khas reading | Each panel is tried again after 10 s and 30 s; one that still fails no longer fails every reading after it (the 198 failures had been one timeout) |
| Run on the real data | UTeM: all 210 Syarat Khas readings done, 28 missing drafts and 59 drafts with Syarat Khas added to published requirements. UTM: 16 missing drafts and 32 with Syarat Khas. UPM: 2 missing drafts. Found: 91 UTeM requirements had been published without Syarat Khas |
| Left | Review and approve the drafts (UTeM 88, UTM 48, UPM 2) in the task inbox; UM (82 programmes, still drafts): read its 95 failed Syarat Khas and create its 87 missing drafts from the same tab |

### Changes since v3 (Step 11 without AI, 1 Dec 2026)
| Change | Detail |
|---|---|
| Measured first | The rule reader was run on all 456 imported Syarat Khas texts before choosing any AI: 81% of lines were already read; what was left was a few repeated patterns, not hard text |
| New patterns | "Gred X dalam mana-mana N mata pelajaran pada peringkat Matrikulasi / Asasi / STPM" becomes credits counted at that level (the eligibility engine now counts STPM, matriculation or foundation grades for a line under that level); tests (MEdSI, MSAT, BMAT), descent, age, sports, music certificates and STAM become conditions to confirm; "yang belum diambil kira" and "tidak termasuk" are left to confirm |
| Result | 950 checkable lines and 223 to confirm; the 51 notes left are information or headings. No AI model, download or API key is used for requirement text |

### Changes since v3 (requirement model v2, 1 Dec 2026)
| Change | Detail |
|---|---|
| **Diploma in a related field** | New line kind `related_field`: the NEC fields a diploma or certificate must be in (table `condition_nec`). A code ending in 0 stands for its whole group (0610 = every 061x code). Students may choose their diploma's detailed field (NEC) in Dokumen akademik (`academic_record.nec_code`) |
| How it is checked | With the student's NEC field: met or not. With only the broad field: a matching broad field is left for the student to confirm (not failed), a different one is not met. A field the student typed is left to confirm |
| Conditions to confirm | A line the system cannot decide no longer fails the student: its sentence joins "to confirm", as declarations do |
| **Use for other programmes** | From a published requirement, an admin copies the Syarat Am (or every line) into other programmes of the same institution, as new drafts; each programme keeps its own Syarat Khas, and another admin still approves each draft. Programmes with an open draft for the route are skipped |
| A-Level / IB points | Not built: no official points table has been confirmed. A-Level minimum grades already work through grade lines on the A-Level scale; IB is not in the student profile |

### Changes since v3 (status, mobile app and diagrams, 26 Nov 2026)
| Change | Detail |
|---|---|
| Status recounted | 13 of 31 done, 8 in progress, 10 not started; Must have 9 of 10 |
| Android app screens (PR #9, Rami) | The signed-in app from Figma "02 / Mobile application", sections 3–10, in BM and EN. Changing the education level is saved with the profile service; other screens show the design's sample content until the mobile back end is connected |
| MoSCoW | The native Android app moves from *Won't have* to *Should have* (the team builds it in Kotlin); a native iOS app stays out |
| Database diagram | `docs/diagrams/erd/edulaunch-erd.drawio` rebuilt from the code: a core page, the full ERD (31 tables, all relationships, identifying vs non-identifying, dependent entities) and one page per service; generated by `gen_db_drawio.py` |
| Decomposition diagram | `docs/diagrams/decomposition/edulaunch-decomposition.drawio`: 9 functions and 28 sub-functions, each named verb + noun; generated by `gen_decomposition_drawio.py` |

### Changes since v3 (public website, 22 Nov 2026)
| Change | Detail |
|---|---|
| Landing (`/ms`, `/en`) | Figma P01 v2: hero, catalogue coverage (live: institutions and published programme count, cached an hour), three starting points (tabs), four steps (`#cara-berfungsi`), planning calendar, highlights carousel (pauses on hover, focus, button or reduced motion), fields, one account, our promise, FAQ, closing CTA. Visitors see it; anyone signed in goes to their home |
| Inner pages | `/tentang`, `/panduan`, `/privasi`, `/terma`, open to everyone, in BM and EN. Privacy and terms describe what the system really does (slip not stored, necessary cookies only, export and delete in Settings); they need a legal review before any commercial launch |
| Contact form (removed 21 Dec 2026) | Public `POST /contact` in the engagement service (new `contact_message` table): 3 messages per e-mail a day, 300 a day in all, a hidden field that drops bot messages. Admins read them in Sokongan, tab "Mesej hubungan", reply by e-mail and mark them answered; answered messages are deleted after 90 days |
| Copy changed from the Figma file | No claims the system cannot back yet: the badge names slip reading, not the mobile app; the mobile app is marked "coming soon"; the footer has no e-mail address, social links or pages that do not exist yet (media, cookies policy, accessibility); "exploration activities" are not promised. University names are those in the catalogue, with the "not affiliated" note |

### Changes since v3 (student portal pages, 22 Nov 2026)
| Change | Detail |
|---|---|
| Student home (`/utama`) | Where students land after logging in: best match they can reach, the one next step, merit, interests, results and saved programmes; Form 1–3 sees Form 4 streams |
| Saved programmes (`/simpanan`) | Save buttons on programme pages, Cadangan and directory cards; the saved list with where the student stands |
| Compare (`/banding`) | Up to three saved programmes side by side, differences marked; no invented rows |
| Eligibility check (`/kelayakan`) | Built, then removed (22 Nov 2026): the programme page already shows the check, so a separate page repeated it |
| Help and support (`/bantuan`, `/admin/sokongan`) | Removed 21 Dec 2026, with the contact form, on the web, the app and the engagement service |
| Roadmap (`/roadmap`) | The road by level, target programme with ePanduan careers, saved plan (new `GET/PUT me/roadmap`), next actions |
| Still "coming soon" in the menu | Exploration activities |

### Changes since v3 (requirement model v2 started, 27 Oct 2026)

| Change | Why |
|---|---|
| Requirements are stored and edited like ePanduan: **Syarat Am** and **Syarat Khas**, lines under SPM / STPM / MUET headings, DAN / ATAU, the official sentence on every line | Owner's request: the ePanduan layout is clearer, and the same structure lets results be matched line by line |
| New line kinds: **N subjects from a list**, **declaration** (student confirms: interview, citizenship, health), **note** (context) | Common in Syarat Khas; without them most real requirements could not be written |
| **Fill from ePanduan**: a draft is filled from the fetched text in one press (rules recognised by pattern: grades, lists, credits, CGPA, MUET, conditions); the admin corrects and another admin approves | Typing every line by hand is slow; recognising by pattern costs nothing and keeps AI for what patterns cannot read (Step 11) |
| **Entry routes per programme** (`PROGRAM_ENTRY_ROUTE`) and the newest average merit are in the programme summary | Recommendations can keep programmes the student's route can enter, and estimate offer chances, before rules are written |
| The eligibility result lists **conditions to confirm** instead of failing the student on them | The system cannot check an interview or health condition from results |

### Changes since v3 (Step 9 built, 27 Oct 2026)

| Change | Why |
|---|---|
| **Terms checked:** ePanduan has no robots.txt and no terms page; the ministry portal policy forbids copying for **commercial** purposes without written consent and says nothing about non-commercial use | EduLaunch is a non-commercial final-year project: facts only, source shown on every programme, admins approve; a commercial launch needs JPT's written permission |
| The importer filters by institution with the site's own search form (tick one institution, press Cari, follow the pages), like a visitor | One institution takes about 15 requests (about a minute at one request every 4 seconds) instead of reading hundreds of 3–9 MB pages |
| An import reads **13 candidate categories** (SPM A/B, STPM S/A, Asasi and Matrikulasi V/M/N/P, STAM T, Diploma G1/G2, DKM E1, DVM E2); each category is an entry route with its own Syarat Am | Owner's list; the same programme accepts several routes with different general requirements |
| Syarat Am (per category), fees, campus, careers and details are kept with each found programme; **Syarat Khas is read only for accepted programmes** | About 400 extra requests per university otherwise; the text is shown on the import list and on the programme's requirements tab as a reference to quote. Turning the text into rules stays Step 11 |
| The parser is in Python (`selectolax`) in the content service, not `cheerio` | The content service is the Python service; same rule: read by label text |
| An institution gets an **ePanduan code** (UC for UTeM). Politeknik, Kolej Komuniti and MARA share one code each, so their found programmes are picked by college name or campus | ePanduan has no code per polytechnic |
| Accepted programmes are prepared by the admin who accepts them (not a "Pembantu JPT" account) | Same two-admin rule, with a person named as preparer |

### Changes since v3 (institution-first programme import, 27 Oct 2026)

| Change | Why |
|---|---|
| Programmes are found **from each institution**: add the institution and its official sources first, then the system reads the programmes it offers | Owner's flow: typing every programme by hand is slow; an institution's own sources say what it offers |
| The institution form gets **official sources**: website, programme page, prospectus PDFs and its ePanduan university code | One place per institution for where its data comes from |
| A **"programmes found"** list per institution: an admin accepts many at once as drafts; another admin publishes | Same two-admin rule; no programme reaches students without people checking it |
| Weekly re-check: new programmes are offered for review; programmes no longer listed are **flagged**, never archived automatically | A missing page can be a site error, not a closed programme |
| "Add programme" by hand stays | For institutions whose sources cannot be read automatically |

### Changes since v3 (career data planned, 27 Oct 2026)

| Change | Why |
|---|---|
| **Guiding rules** added at the top of this roadmap | Keeps every step on target: verified Malaysian data, AI drafts and people approve, sources shown |
| New **Step 13: career data and study roadmap**, after the JPT import | Branch "continue to a degree" needs real programmes and requirements first |
| Careers get a **MASCO 2020 code**, qualification level (MQF) and source; fields use NEC codes | Careers must match Malaysian job classes and qualification levels |
| When a field has no career data: "being prepared" for the student, a data-gap task for admins, AI drafts from **whitelisted Malaysian sources** (MASCO, MyCOL, MQA, professional bodies, JPT), admin approval | A live AI answer could invent jobs or use other countries' routes |
| Salaries stay hidden until an official source exists (for example KESUMA's starting-salary guidelines by MASCO category) | No guesses about pay |

### Changes since v3 (JPT import planned, 27 Oct 2026)

| Change | Why |
|---|---|
| **Programme data from the JPT ePanduan site** becomes the next work (Steps 9 and 11), before the public website (now Step 12) | Typing real requirements by hand for many programmes is too slow; real catalogue data was the biggest risk |
| Step 9 imports the programme list and **merit averages** first; requirements follow in Step 11 | The list pages are plain server pages and easy to read; merit averages unblock offer-chance prediction (`ADMISSION_STAT`) |
| **Requirement model v2** (Step 10) comes before importing requirements | Real requirement documents use general requirements per university, alternative sets (A or B), "2 credits from this list", diploma fields by NEC code and conditions the system cannot check; the importer needs a place to store them |
| Claude (Anthropic API) is allowed for extracting **public** requirement text | Owner's decision. Personal data still never goes to an AI provider without no-training terms |
| Nothing imported is published automatically: the importer prepares drafts as a "Pembantu JPT" account and an admin approves them | Same two-admin rule as Step 8 |
| **Gate:** the importer runs only after the ePanduan terms of use are checked (and, ideally, JPT agrees). If not allowed: university prospectus PDFs with AI extraction, and manual entry | We do not bypass logins, CAPTCHAs, rate limits or terms |
| Interest test and activities move one sprint later | Capacity goes to real data first |

### Changes since v3 (Step 8, 27 Oct 2026)

| Change | Why |
|---|---|
| Admin console built: home with today's tasks, task inbox (for me / returned / my drafts / waiting), institutions, programmes, requirement wizard and review screen | Step 8; follows Figma Admin v2 (A1, A5, B1, B2, B3) |
| Programmes now go through the same two-admin rule as requirements: draft → another admin approves → students see it; published programmes can be archived | Nobody publishes their own work |
| Requirements are written as sentences ("Pelajar perlu minimum B dalam Matematik", "SALAH SATU daripada"), each with the sentence from the source and a link to the official source; a new version starts from the published rules | Admins are mostly not IT people |
| New entry routes **SVM, SKM, DVM and DKM**; a student uses their own route first, then the closest general one (SVM → certificate → SPM; since 30 Dec 2026 DVM and DKM use their own route only) | Certificate and DVM/DKM holders were checked against the wrong route |
| Not in Step 8: training mode, guided tour, help search, audit trail screen, and mapping subjects or fields that students typed themselves | Kept for later steps so Step 8 stays testable |

### Changes since v3 (levels revised, 26 Oct 2026)

| Change | Why |
|---|---|
| New level **after certificate** (Sijil Politeknik / Kolej Komuniti, SVM, SKM 1–3); target studies: diploma, DKM/DLKM | These students continue to a diploma; they were missing |
| **Pre-university and diploma merged** into one level, with the qualification chosen in a dialog: STPM, matriculation, foundation, A-Level, diploma, DVM, DKM/DLKM | All lead to a degree and are judged on CGPA, MUET and (for diplomas) a related field |
| Record rules cover five stages: certificate → diploma keeps the certificate; moving down or switching within a stage deletes what no longer fits, after confirming | Matching must not use results entered by mistake |
| Admin entry routes (Step 8) and the catalogue need certificate, SVM, SKM, DVM and DKM routes | Requirements are stored per entry route |
| Matriculation records its **stream** (Science modules I–III, Engineering, Accounting, Professional Accounting) with subject grades; foundation records its **field and programme** with optional subject grades | Degree programmes check related fields and specific grades (e.g. B in Biology); both feed degree recommendations |
| Figma onboarding, level dialog and certificate form to be updated | The design still shows the old five levels |

### Changes since v3 (Step 6)

| Change | Why |
|---|---|
| Results form and profile page done | Step 6 |
| **Step 6b** done: diploma and pre-university students record what degree programmes actually check (CGPA, MUET, diploma field, STPM/A-Level grades) plus basic SPM | Researched from public university entry requirements |
| Subjects: searchable system dropdown, 83 official subjects, students can add an unlisted subject by name | Students take subjects such as Bahasa Arab or Tasawwuf |
| Records kept per year and listed as history | A Form 1 student's results stay when they move to Form 4 |
| Level changes: moving up keeps records; moving down or switching qualification deletes the records that no longer fit, after the student confirms in a dialog; the qualification after SPM is asked once and only its form is shown | Matching must not use results entered by mistake |
| Slip upload button from Figma not shown yet | OCR is a later item (Slip upload + OCR); no button that does nothing |

### Changes since v3 (Step 5)

| Change | Why |
|---|---|
| **Accounts** screens done: sign up, log in, forgot password, new password, onboarding | Step 5 |
| Every portal page needs an account; only the account pages are public | Matches the Figma design: the sidebar is the private portal, the public website is separate |
| Sidebar works on phones (menu button) and can be shrunk to icons on desktop | Found during review: the portal was not responsive |
| New **Step 9: public website** | The landing and information pages from Figma are not built yet |
| `pnpm admin:grant <email>` | Teammates can test the admin console locally |

### Changes in this update (v2 → v3)

| Change | Why |
|---|---|
| **CI on GitHub** done; integration tests for all services | Every push is now checked automatically |
| **Seed catalogue** started with clearly marked sample data | Screens and demos needed data now; real data from official sources still to do |
| **Programme search** screens done (directory, filters, programme page with requirements) | Step 4 |
| **Bahasa Melayu / English** moved from "Could have" to **Done** | Team decision: the whole system is bilingual from the start, so every new screen ships in both languages |
| Programme cards show information only, no pictures | Admins should not have to upload a picture for every programme |
| Services keep running when RabbitMQ is down | Found during manual testing |
| Recommendation reasons become data the web app translates | **Done**: the eligibility check (Step 7) and the recommendations list (`/cadangan`) both carry rule details the web app words in BM/EN |

### Changes in the previous update (v1 → v2)

| Change | Why |
|---|---|
| Architecture is now **five services behind an API gateway** instead of one Next.js app | Team decision; see [architecture.md](architecture.md) |
| Data isolation uses **one Postgres schema and role per service** instead of row-level security on shared tables | Fits the service split; tested |
| Sprint 1 marked done; several Sprint 2–9 back-end items started early | Built during setup |
| New items: **CI on GitHub**, **staging deployment**, **API documentation page** | Needed for a team of several people and for the demo |
| New risks: service complexity, free hosting limits | Came with the architecture choice |
| Seed catalogue moved to the top of Sprint 2 | Every screen and demo depends on it |

---

## 1. Now / Next / Later

### Now — foundation and core value (Weeks 1–8)
| Item | Outcome | Status | What is left |
|---|---|---|---|
| Project setup | Monorepo, five services + gateway, local Supabase in Docker, one-command bootstrap, unit tests | **Done** | — |
| CI on GitHub | Build, type-check and tests on every pull request | **Done** | — |
| Bahasa Melayu / English | Every screen and catalogue name in both languages, `/ms` and `/en` addresses, remembered choice | **Done** (official text: 15 Dec 2026) | Programme names, requirement sentences, careers, fees and notes from official sources: a reviewed glossary and the official MASCO job titles come first, the local model translates the rest (shown similar known pairs as examples), and an admin checks and corrects both languages with the BM / EN button on the programme's details, requirements and edit pages. Keep adding both languages for each new screen |
| Data model | Tables from the ERD in each service's schema, migrations | **Done** | Slips are read in memory and not stored, so no slip bucket is needed |
| Seed catalogue | 5 universities, 30–50 programmes, Form 4 streams, a few certificate and skills programmes; requirements entered by hand and checked | **In Progress** (1 Dec 2026: every UTeM, UTM and UPM requirement slot now has a published requirement or a draft with Syarat Khas, waiting for review) | Real data from official sources through the JPT import (Steps 9 and 11); seed script and 14 sample programmes are done |
| Accounts | Sign up, log in, reset password, choose education level | **Done** | — |
| Academic profile (manual) | Subjects from the catalogue, add/remove, grade validation | **Done** | — |
| Programme search | University + field comboboxes, programme details | **Done** | — |
| Eligibility engine | Eligible / almost / not yet, with the reason for each rule | **Done** | — |
| Admin catalogue | Create and edit institutions, programmes, requirements (draft → publish) | **Done** (manual check waiting) | Map subjects and fields that students type themselves to the catalogue (moved to Next) |

**Milestone M1 (Week 8):** a student can enter SPM results and see which seeded programmes they qualify for. An admin can edit and publish a programme.

### Next — intelligence (Weeks 9–18)
| Item | Outcome | Status | What is left |
|---|---|---|---|
| Programmes from each institution | Institution → its official sources → its programmes found automatically (ePanduan by university, its own site or prospectus) → admin accepts → published; merit averages into `ADMISSION_STAT` | **On Hold** (8 Dec 2026) | ePanduan import done (Step 9, manual check waiting). On hold by decision: weekly automatic re-check and the institution's own site or prospectus |
| Requirement model v2 | Syarat Am, alternative sets, credits from a list, NEC field rules, self-confirmed conditions, copy to other programmes | **In Progress** | Done: Syarat Am / Khas by section, ATAU sets, N from a list, declarations, fill from ePanduan, copy approved requirements, programme facts as ePanduan lists them. Left: diploma field by NEC code, A-Level / IB points |
| JPT import (requirements) | Requirement text parsed by rules, AI only for what rules cannot read, validated, drafts for admin approval | **Done** (1 Dec 2026) | Step 11: rules read every condition in the 456 imported texts; no AI or API key needed |
| Interest test + activities | RIASEC result, activity ratings | **Done** (13 Dec 2026) | Interest test (9 Nov 2026) plus **exploration activities** at `/aktiviti`: five short bilingual tasks (programming, circuits, chemistry, small business, poster design) with each answer explained; the student rates how much they enjoyed it (1–5) and the rating moves their interest fit for that field by up to ±0.1 in recommendations |
| Recommendation v1 | Score, rank, template reasons, top-match card | **Done** (22 Nov 2026) | `/cadangan` (eligibility first, then interests 40%, subject strength 35%, earlier study 25%) and the top-match card on the student home |
| Merit calculator | Formula per entry route, target vs actual labels | **Done** (8 Nov 2026) | Merit Lab: SPM, STPM, matriculation, foundation and diploma formulas copied from the ePanduan merit calculator's own code, with its official SPM subject list; live "what if". Next: show the student's merit beside each programme's average merit (prediction v1) |
| Slip upload + OCR | Upload, local OCR, review screen with flagged rows | **Done** (22 Nov 2026) | SPM slip: the portal PDF is read from its text, a photo or scan with local OCR (RapidOCR) in the content service; rows matched by the official 4-digit subject codes, unsure rows flagged, nothing saved until the student saves. The file is read in memory and never stored (no slip bucket needed). Later: STPM and diploma transcripts |
| Prediction v1 | Margin bands from `ADMISSION_STAT`, "No data" state | **Done** (8 Nov 2026) | The programme page shows the student's merit beside the programme's ePanduan average merit, only when both belong to the same group of candidates (SPM leavers or pre-university); bands are a house rule (+3 above, -2 near) and never shown as a chance or a promise |
| Alternative pathways | Certificate/skills programmes, stepping-stone pathways, what-if "improve a result", supportive wording | **Done** | Done (7 Dec 2026): "Laluan lain" on the programme page, worked out from the catalogue: steps through another route the programme takes (diploma, matriculation or foundation, certificate, skills, STPM) and similar programmes, each checked against a published requirement; what-if: the fewest grade raises that would make the student eligible, and "Cuba gred lain" to try other grades (never saved) |
| Study roadmap | Roadmap per level: Form 1–3 stream suggestion, after-Diploma branches (work now, degree, professional qualification, work first) with careers | **Done** (13 Dec 2026) | Roadmap by level, target programme with careers, MASCO careers with salaries, after-Diploma branches and the roadmap as a tree (10 Dec 2026), data-gap list, and **career drafts** for NEC fields eMASCO links no occupation to (`/admin/draf-kerjaya`: the text model ranks the nearest field's MASCO occupations, admins approve; students see only approved ones, labelled) |
| Notifications | Requirement change alerts, result-release prompts | **Removed** (31 Dec 2026) | Not needed for now; removed from the website, the admin console, the Android app and the services. It had: Requirement change notices, support answers, Kemas kini and unread badge, and **result-release notices**: admins record official release dates with a source (`/admin/pengumuman-keputusan`); on the day students still waiting for those results are told once; settings toggle |
| All education levels | Form 1–3, Form 4–5, after SPM, after certificate (Sijil/SVM/SKM), after pre-university or diploma (STPM, matriculation, foundation, A-Level, diploma, DVM, DKM) | **Done** (8 Dec 2026) | Results forms and the student home per level (Form 1–3 sees Form 4 streams by interest fit); alternative pathways for students who do not qualify yet |
| Staging deployment | The whole system online for supervisors and testers | Not Started | Choose free hosting; production compose file; deployment guide |

**Milestone M2 (Week 18):** end-to-end demo for every education level: upload a slip, get explained recommendations with offer chances, save a roadmap.

### Later — automation and polish (Weeks 19–28)
| Item | Outcome | Status | What is left |
|---|---|---|---|
| Content pipeline | Source list, weekly crawl, checksum change detection | **Done** (13 Dec 2026) | Source registration and change detection; ePanduan import; **prospectus PDFs** (the same file is never read twice, by checksum); **weekly re-check** of ePanduan, off by default (`EPANDUAN_WEEKLY_RECHECK`) until reading is allowed |
| AI extraction | Drafts with quotes, validation, admin diff review | **Done** (13 Dec 2026) | Prospectus PDFs on the institution Import tab: the local model proposes programmes page by page; each must quote the page word for word, level from the name, duration only when quoted; admins add each through the normal form as a draft. Requirement text stays rules-first (Step 11) |
| Ask AI (RAG) | Embedded chunks, cited answers, no visible quota (silent fair-use guard) | **Done** (8 Dec 2026) | `/tanya-ai` chat: free local models (Qwen2.5 7B, EmbeddingGemma), hybrid search over published programmes, institutions and MASCO careers, answers cite their sources and are checked (citations, every figure in a cited source, no refusals or leaked instructions); questions about the student's own eligibility go to the "Can I get in?" check. Safety checks before the model: instruction attacks, harmful topics, personal data, self-harm (help lines), off-topic (embedding distance). 20 questions per 10 minutes per student, not shown. Known limits: English answers may translate programme names; general questions with no source are not answered |
| PWA | Installable mobile app from the same codebase | **Done** (13 Dec 2026) | Manifest, icons, installable; the service worker shows an offline page and caches no personal data; install panel in Tetapan |
| Prediction v2 | Logistic regression if 3+ years of data exist | Not Started | |
| Evaluation | Golden sets, back-test, user test with 10–15 students | **In Progress** | `docs/evaluation.md` parts 1–4 done (eligibility golden set, requirement reading, Ask AI; offer chance cannot be back-tested with one year of data); user test kit ready in `docs/user-test/`. Left: run the user tests (part 5) |
| Hardening | Accessibility, performance, security review, backups | **In Progress** | Done (13 Dec 2026): error pages in both languages, security headers (CSP, frame, content-type, referrer, permissions, HSTS in production), gateway rate limits and Helmet, `pnpm audit --prod` clean. Left: accessibility pass during user tests, backups on staging |
| Write-up and demo | Report, slides, recorded demo | Not Started | |

**Milestone M3 (Week 24):** feature freeze. **M4 (Week 28):** final demo and report.

---

## 2. Sprint plan (two-week sprints)

| Sprint | Weeks | Goal | Status |
|---|---|---|---|
| 1 | 1–2 | Setup, database schema, auth, service skeletons | **Done** (plus early back end for Sprints 2–9) |
| 2 | 3–4 | **Seed catalogue**; CI; programme search and detail screens; BM/EN | **Done** except real catalogue data (still at risk) |
| 3 | 5–6 | Sign-in screens; academic profile screens with subject picker | **Done** (Steps 5–6) |
| 4 | 7–8 | Eligibility on screen with real data; admin programme editing; requirement review screens; **M1 demo** | **Done** (Steps 7–8); M1 demo ready |
| 5 | 9–10 | **JPT import part 1** (programme list, NEC fields, merit averages); requirement model v2 | **In Progress** (Step 9 built) |
| 6 | 11–12 | **JPT import part 2** (requirements, Claude extraction); recommendation dashboard card | |
| 7 | 13–14 | Interest test and activities; merit calculator | |
| 8 | 15–16 | Prediction v1 with JPT merit data; slip upload and OCR; alternative pathways + what-if | |
| 9 | 17–18 | All education levels; roadmap and notifications screens; staging deployment; public website; **M2 demo** | |
| 10 | 19–20 | Content pipeline: prospectus PDFs, weekly schedule for every source | |
| 11 | 21–22 | AI extraction for PDFs; golden-set accuracy check | |
| 12 | 23–24 | Ask AI (RAG); PWA; **M3 feature freeze** | |
| 13 | 25–26 | Evaluation, user test, fixes | |
| 14 | 27–28 | Report, demo, buffer; **M4 final** | |

---

## 3. Priorities (MoSCoW)

| Must have | Should have | Could have | Won't have (this project) |
|---|---|---|---|
| Accounts (student, admin) | Slip upload + OCR | Prediction v2 (logistic regression) | Parent, guardian or counsellor accounts |
| Academic profile with subject add/remove | Prediction v1 | Ask AI (RAG) | Native iOS app |
| Programme search | Interest test + activities | Content pipeline automation | Payments or applications on behalf of students |
| Eligibility engine | Study roadmap | PWA install | Self-hosted cloud GPU |
| Recommendation with reasons | Notifications | API documentation page (Swagger) | Coverage of every institution in Malaysia |
| Admin catalogue with draft → publish | Merit calculator | | |
| Seed catalogue | Alternative pathways for students who do not qualify yet | | |
| Plain-language admin console: task-first home, step-by-step wizards, help on each screen | Admin practice mode (sandbox with sample data and missions) | | |
| CI on GitHub | Staging deployment | | |
| | Android app (native, Kotlin) on the same back end | | |
| Bahasa Melayu and English for every screen | | | |

---

## 4. Dependencies

| Item | Depends on | Risk if late |
|---|---|---|
| Real decisions by students | Real catalogue data from official sources (JPT import, Steps 9 and 11) | Sample data must stay clearly marked "Contoh" |
| JPT import | ePanduan terms of use allow automated reading (or JPT agrees); the site's page layout | Fall back to prospectus PDFs with AI extraction and manual entry |
| Study roadmap (Step 13) | JPT import (degree branch), NEC field codes, career data from MASCO and other whitelisted sources | Branches show "being prepared"; students are not given unverified careers |
| Recommendation | Eligibility engine (done), interest test, seed catalogue | No core demo |
| Alternative pathways | Certificate/skills programmes and pathways in the catalogue | Students with weak results see only "almost eligible" options |
| Prediction | Merit averages from ePanduan (`ADMISSION_STAT`) | Show "No data"; do not block the release |
| Slip OCR | Sample slips for testing (with consent, personal details removed) | Manual entry stays available |
| AI extraction | Content pipeline; an Anthropic API key (public text only) | Admin keeps entering data by hand |
| Ask AI | Published content chunks and embeddings | Feature hidden until ready |
| Staging deployment | Hosting decision (free VM vs free platform tiers) | Demo only on a laptop |

---

## 5. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Scope too large for two semesters | High | Keep "Could have" items out until M2 is done |
| Missing historical admission data | High | Prediction shows data coverage; focus demo on programmes with data |
| Free hosting limits (sleeping services, monthly hour caps) | High | Run all services on one free VM, or wake services before demos; decide by Sprint 8 |
| Five services are harder to run and debug than one app | Medium | Shared packages, one bootstrap command, health checks, keep to five services |
| Teammates' machines differ (Windows/Mac) | Medium | `pnpm doctor` checks tools; setup guide covers both |
| Free AI tier changes | Medium | Provider-agnostic AI client; local model fallback |
| Wrong requirement data | Medium | Admin approval, quotes as evidence, golden-set checks |
| ePanduan terms do not allow automated reading | Low (checked 27 Oct 2026: no robots.txt or terms page; commercial reuse needs written consent) | Non-commercial use only, slow polite reading, source shown; ask JPT for written permission before any commercial launch; fall back to prospectus PDFs |
| AI career drafts that do not fit Malaysia | Medium | Whitelisted Malaysian sources, MASCO and MQF checks, quotes, admin approval |
| ePanduan changes its page layout | Medium | Parser reads labels, not positions; a run that finds no programmes stops and alerts instead of wiping data; saved pages as test fixtures |
| A screen ships in one language only | Low | Tests check both dictionaries have the same keys; guideline in CONTRIBUTING |
| Team availability around exams | Medium | 10% buffer; milestones before exam weeks |

---

## 6. Success measures for the final report

- A student completes onboarding and sees recommendations in under 5 minutes.
- At least 95% of slip rows read correctly before review.
- At least 90% of extracted requirement fields correct before admin review.
- At least 70% of tested students rate their top 5 recommendations as useful.
- Running cost stays at RM0 per month during development.
