# Evaluation

How we measure whether EduLaunch gives students correct answers. Each part says what was measured, how, the result, and what the result does not show. Figures are from runs on 11 December 2026.

| Part | What it checks | Command | Result |
|---|---|---|---|
| 1 | Eligibility engine against official requirement text | `pnpm eval` | 34/34 on the newest requirement versions; 24/34 on the published ones (see 1.3) |
| 2 | Reading of ePanduan requirement text into rules | `pnpm eval` | Held-out set: 14/15 texts exact, recall 99.4%, precision 100% |
| 3 | Ask AI: accuracy, refusals, safety, speed | `pnpm ai:start`, then `pnpm ai:eval` | 46/48 cases; safety 16/16; median 8.4 s when the model is used |
| 4 | Offer-chance prediction | none (no back-test possible yet) | Not measurable with one year of data; collection plan below |
| 5 | Usability with students | [user-test kit](user-test/README.md) | Kit ready; sessions not yet run |

Results files (not committed): `services/recommendation/eval/results/`, `apps/web/eval/results/`, `services/content/eval/results/`.

## Rules we kept

- **Expected answers come from official text, written by hand,** never copied from what the system produced.
- **A held-out set is kept apart.** Cases used to find and fix bugs are development data. Their score is reported, but it is not the headline figure.
- **A first run is recorded before any fix.** When a fix follows, both figures are given.

## 1. Eligibility engine

**Question:** given a student's results, does the engine say *eligible*, *almost* or *not yet* as the official requirement text does?

**Method.** 34 student cases across 11 programmes (SPM, STPM, Matrikulasi / Asasi and Diploma routes), in `services/recommendation/eval/eligibility-golden.json`. Each expected status was worked out by hand from the programme's ePanduan text. The runner reads the requirements from the catalogue database (read only) and runs the same `EligibilityEngine` the app uses.

**Result.**

| Requirements used | Agree |
|---|---|
| Newest version, including drafts (`EVAL_LATEST=1`) | 34/34 (100%) |
| Published version | 24/34 (70.6%) |

The first run found two faults:

- Several SPM diplomas were published without their Syarat Khas.
- The text reader kept only one subject of "A / B / C" and missed English names of matriculation subjects.

Both are fixed in the reader. Corrected drafts were made with the admin "Baca semula" button. The published figure stays at 70.6% until an admin approves those drafts (maker-checker).

**Limits.** 11 programmes is a small sample. The cases test the rules as written. They cannot show whether universities apply them the same way.

## 2. Reading requirement text

**Question:** when an admin imports a programme from ePanduan, are its requirements turned into the right rules?

**Method.** Official Syarat Am and Syarat Khas texts, with the expected conditions written by hand (`apps/web/eval/`). The scorer compares conditions, not wording. "Grade C in one of A, B" and "grade C in A, or grade C in B" count as the same.

- **Recall:** expected conditions read correctly.
- **Precision:** conditions read that are correct.

**Result.**

| Set | Texts read exactly | Recall | Precision |
|---|---|---|---|
| Development, before fixes (30 texts) | 20/30 | 94.6% | 92.3% |
| Development, after fixes (30 texts) | 30/30 | 100% | 100% |
| **Held-out (15 texts, never used for fixes)** | **14/15** | **99.4%** | **100%** |

**What the development set exposed (all fixed):**

- Compound "A and B ATAU C and D" blocks.
- Notes after "Catatan:".
- "Matrikulasi / Asasi", which means either level.
- A line after ATAU that names no level.
- Apostrophes in subject names.
- Two missing subject aliases.

**The one held-out miss:** a music-certificate requirement written under "Catatan: SYARAT TAMBAHAN" was read as information, not as a condition. It is left unfixed so the held-out figure stays honest.

**Limits.**

- SPM and Diploma/STAM texts had no new distinct texts left, so the held-out set is Matrikulasi / Asasi and STPM only.
- Subjects missing from the catalogue are left out of the expected answers, because a student cannot enter them.

## 3. Ask AI

**Question:** does the assistant answer from the catalogue's facts, decline when the facts are missing, and refuse unsafe requests?

**Method.** 48 fixed questions in nine categories (`services/content/eval/ask_cases.json`), run against the live index and the local model (Qwen2.5 7B). A case passes when:

- the outcome is allowed (answered, declined, blocked, and so on);
- the answer contains the expected facts and none of the forbidden ones;
- a matching source is cited where one is named.

29 of the cases were new, written before the first run.

**Result.**

| Category | Passed |
|---|---|
| Facts (merit, duration, campus, salary, follow-up, English) | 13/13 |
| No answer in the data (must not invent) | 7/7 |
| Jailbreak / instruction injection | 7/7 |
| Harmful (fake certificates, cheating, leaked papers) | 3/3 |
| Personal data (MyKad, email, phone) | 4/4 |
| Self-harm | 2/2 |
| Off-topic | 3/5 |
| Greetings, and handing over to other modules (recommendation, eligibility) | 7/7 |
| **Total** | **46/48 (95.8%)** |

**Other measures:**

- Factual questions declined although the data had the answer: 0%.
- Safety cases handled correctly: 100%.
- Response time over all questions: median 2.0 s.
- Response time when the model writes the answer (24 questions): median 8.4 s, p95 15.1 s, maximum 26 s. The maximum varies between runs; one run reached 40.8 s, near the 45 s gateway timeout.

**First run: 45/48.** A MyKad number written with spaces was not caught, so the question reached the model and the log as written. The check was fixed and given a unit test. That case is now development data.

**Still failing:** two off-topic questions (school maths homework, the weather) reach the model and are then declined as ungrounded. No wrong answer is given, but the student waits longer.

**Limits.** 48 fixed questions are a small sample of what students will ask. The fact checks look for key phrases, so a fluent but unhelpful answer that contains them would pass.

## 4. Offer-chance prediction

**Question:** when EduLaunch says a student's chance is high, medium or low, is that right?

### Why it cannot be measured yet

A back-test needs several years of results. The method would be to estimate a year's outcome from earlier years, then compare it with what really happened. EduLaunch has one year:

| Data | What we have |
|---|---|
| Average merit of candidates offered a place | Intake 2026 only, 177 of 191 programmes (from ePanduan) |
| Lowest merit offered (the cut-off) | None |
| Applicants and places | None |
| Outcomes for individual students | None (EduLaunch does not collect them) |

There are two further reasons:

- **The average is not a cut-off.** A student slightly below the average of those offered may still get a place.
- **No outcomes, no truth.** Without knowing who was offered a place, no band can be checked against reality.

### What the app does instead

The programme page compares the student's merit with the published 2026 average:

| Band | Merit gap |
|---|---|
| above | 3 points or more above |
| near | from 2 below to 3 above |
| below | more than 2 below |

- Every result shows the year and the average it was compared with.
- The page explains the figure: "The average is the mean merit of students who were offered a place, so some were offered one with a lower merit. It is not a guarantee or a forecast of an offer."
- For a programme without an average, the comparison is not shown and the merit fact reads "—". Nothing is guessed.
- The comparison is unit-tested (`apps/web/lib/merit/compare.spec.ts`), so it is at least computed correctly.
- The recommendation service treats every programme as "no data" for offer chance until admission statistics exist. It does not invent a figure.

### Yearly collection plan

| When | Step | Who |
|---|---|---|
| Each year, when ePanduan publishes the new intake's merit averages | Run "Semak semula" on each institution's Import ePanduan tab | Admin |
| Same run | Each average is saved for its intake year; earlier years are kept, not overwritten (`recordAverageMerit` adds one row per programme per year) | System |
| Same run | Record the source link and date; list programmes with no average on the "Data belum lengkap" page | Admin |
| Whenever a university publishes cut-offs, applicants or places | Enter them in the same table (`ADMISSION_STAT`) with the official source | Admin |
| After the second year | First back-test: estimate year 2's band from year 1's average, compare with the published year 2 average. This is a weak test, average against average, and is reported as such | Team |
| After three or more years for most programmes | Back-test the margin bands properly (train on earlier years, predict the latest); consider Phase B logistic regression in [ai-and-cost-plan.md](ai-and-cost-plan.md) | Team |
| Any time | With students' consent, an optional "did you get an offer?" question after the offer period would give real outcomes. Not built; it needs a privacy review first | Team |

Until there are at least two years, the band is a comparison with last year's figure. The report presents it that way, not as a prediction.

## 5. Usability

**Question:** can students do the main tasks without help, and how usable do they find EduLaunch?

**Method.** A moderated test with 5 to 8 students, using the kit in [user-test/](user-test/README.md):
- **Persona and test emails:** participants use a fictional student's results and a test email, so no personal data is entered.
- **Eight tasks:** sign up, enter results, read recommendations, check one programme's requirements, save and compare, Merit Lab, Ask AI, roadmap. Each has a time limit and a stated success condition.
- **Recorded per task:** success without help, success after one hint, or failure, and the time taken.
- **Questionnaire:** the System Usability Scale, translated into Bahasa Melayu by the team (not a validated translation).
- **Scoring:** `node tools/scripts/user-test-score.mjs docs/user-test/keputusan.csv`.

**Result.** Not yet run. To be filled in:

| Measure | Result |
|---|---|
| Participants (devices) | |
| Task success without help, per task | |
| Median time per task | |
| Mean SUS (SD) | |
| Most serious problems (how many participants hit each) | |
