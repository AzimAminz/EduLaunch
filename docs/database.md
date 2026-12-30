# EduLaunch database

31 tables in five schemas, one per service. Each service owns its tables; links between services (for example a
student's recommendation to a programme) hold the other table's id without a foreign key.

The diagram is `docs/diagrams/erd/edulaunch-erd.drawio`, built from the code by
`python3 docs/diagrams/scripts/gen_db_drawio.py`. Run it again after changing a table:

| Page | What it shows |
|---|---|
| 1 Core ERD | The 14 tables the system is about (student, results, interests, programmes, requirements, recommendations), key columns only |
| 2 Full ERD | All 31 tables, grouped by service, with the foreign keys inside each service |
| 3 profile … 7 content | One page per service database: its tables in full, plus the other services' tables it points to (grey, dashed) |

The functional decomposition is `docs/diagrams/decomposition/edulaunch-decomposition.drawio`
(`gen_decomposition_drawio.py`).

## Naming rules

- Tables are singular nouns (`program`, not `programs`). A table that links two others is named after both
  (`program_field`, `condition_subject`).
- Every table's key is `id`. In diagrams it is shown as `<table>_id` so a foreign key reads the same on both sides.
- Columns say what they hold: `program_code`, `official_text`, `min_grade`. Yes / no columns start with `is_` or
  `has_`; times end with `_at`; years with `_year`.
- Status columns use a fixed list of values (`draft`, `in_review`, `returned`, `published`, `archived`).

## The lecturer's diagram and where each entity is

| In the diagram | Table | Note |
|---|---|---|
| Student | `student` (with `account` for the login) | Admins have an `account` but no `student` row |
| Question | `question` | Each statement of the interest test |
| Assessment | `assessment` | One row per student and question: the answer. The RIASEC result is kept on `student` |
| Recommendation | `recommendation` | One row per student and programme |
| Program | `program` | |
| Entry Requirement | `entry_requirement` and `requirement_condition` | A requirement version per programme and route, and its lines |
| Conditional Subject | `condition_subject` | The subjects a requirement line names |
| Academic Record | `academic_record` | SPM, STPM, diploma… results of a student |
| Record Subject | `record_subject` | One grade in one subject of a record |
| Subject | `subject` | |

`entry_requirement` is split into a header and lines because one programme has several requirement lines per route
(Syarat Am and Syarat Khas, "Gred C bagi Bahasa Melayu", "PNGK 2.00"…) and each version is reviewed as a whole.

## Tables

### Identity (`profile`)

**account**: a person who logs in. `full_name`; `role` (`student` or `admin`); `account_status`; `created_at`. The
email and password are kept by Supabase Auth.

**student**: the student details of an account. `account_id`; `education_level` (form 1–3, form 4–5, after SPM…);
`form_year`; `higher_qualification` (STPM, matriculation, diploma… after SPM); `stream_program_id` (chosen Form 4
stream); `school_name`; `date_of_birth`; `riasec_scores` and `interest_test_at` (the interest test result).

### Academic profile (`profile`, `catalogue`)

**subject**: a school or exam subject. `subject_name`; `aliases` (other names, "BM"); `category`; `qualification`
(SPM, STPM…); `is_mandatory`.

**academic_record**: one set of results. `student_id`; `qualification`; `record_kind` (actual or target);
`exam_year`; `cgpa`; `muet_band`; `entry_source` (typed or read from a slip); `document_file`; `record_status`;
`confirmed_at`; `field_id` and `programme_name` for a diploma.

**record_subject**: one grade. `record_id`; `subject_id`; `grade`; `ocr_confidence` (how sure the slip reader was);
`review_note`.

### Self discovery (`profile`, `catalogue`)

**question**: `question_text`; `riasec_type` (R, I, A, S, E or C); `test_version`; `display_order`; `is_active`.

**assessment**: `student_id`; `question_id`; `answer` (1 = not like me … 5 = very like me); `answered_at`.

**activity**: a short task for one field. `field_id`; `activity_title`; `activity_type`.

**activity_attempt**: `student_id`; `activity_id`; `enjoyment_rating`; `reflection`; `completed_at`.

### Programme catalogue (`catalogue`)

**institution**: `institution_name`; `short_name`; `institution_type`; `state`; `website_url`; `epanduan_code` (two
letters, UC); `deletion_requested_by` (no longer used).

**institution_source**: an official page of an institution. `institution_id`; `kind` (website, prospectus…); `url`;
`label`.

**field**: a broad field of study used for recommendations. `field_name`; `parent_field_id`; `riasec_weights`.

**nec_field**: the national education code (0712…). `nec_code`; `nec_name`; `field_id` (the field it suggests).

**program**: a programme (or a Form 4 stream). `program_code` (as on ePanduan, UC6522001); `program_name`;
`institution_id`; `study_level`; `duration_semesters`; `study_mode`; `nec_code`; `campuses`; `careers`; `fees`;
`note`; `is_stem`, `is_tvet`, `bumiputera_only`, `has_interview`, `joint_degree`, `feeder`; `source_url`;
`publish_status`; `prepared_by` and `approved_by` (who prepared and who published); `pending_changes` (a change not published yet).

**program_field**: the fields a programme belongs to.

**program_entry_route**: the routes a programme takes candidates from. `program_id`; `entry_route` (spm, stpm,
matrikulasi, diploma…); `source_category` (the ePanduan category, stpm:S).

**program_pathway**: a programme that leads to another (diploma to degree). `from_program_id`; `to_program_id`;
`condition_text`; `min_cgpa`.

**saved_program**: `student_id`; `program_id`; `in_comparison`; `note`; `saved_at`.

### Eligibility (`catalogue`)

**entry_requirement**: one version of a programme's requirements for one route and one ePanduan candidate category
(STPM Sains and STPM Sastera can differ; categories with the same text share one requirement). `program_id`;
`entry_route`; `source_category` (stpm:S; null when written without ePanduan); `version_no`; `review_status`;
`source_url`; `prepared_by`; `approved_by`; `return_reason`. A student qualifies through whichever category of their
route they meet.

**requirement_condition**: one line of a requirement. `requirement_id`; `part` (general = Syarat Am, special =
Syarat Khas); `section` (SPM, STPM, MUET…); `position`; `or_group` (lines with the same number are alternatives,
ATAU); `condition_type` (`min_grade`, `subjects_from_list`, `min_credits`, `min_cgpa`, `min_muet`, `declaration`,
`note`); `min_grade`; `min_value`; `min_count`; `official_text` (the sentence as ePanduan writes it); `field_id`.

**condition_subject**: `condition_id`; `subject_id`; `position`.

**admission_stat**: `program_id`; `intake_year`; `lowest_merit`; `average_merit`; `applicants`; `places`.

### Recommendation (`recommendation`)

**recommendation**: `student_id`; `program_id`; `eligibility`; `score`; `offer_chance`; `is_top_match`;
`is_target_based`; `reasons`; `missing`; `generated_at`.

### Planning (`profile`, `catalogue`)

**career**: `field_id`; `career_title`; `description`; `min_study_level`; `outlook_note`.

**roadmap_step**: one step of a student's plan. `student_id`; `step_order`; `step_type` (route, field, programme, career or
note); `program_id` (empty when the plan names a programme many institutions teach); `career_id`; `step_label`.

### Careers from MASCO 2020 (`catalogue`)

Facts and links from eMASCO (KESUMA), loaded from `services/catalogue/src/seed/data/masco-2020.json` with
`pnpm --filter @edulaunch/catalogue-service masco:load` (also part of `pnpm db:seed`). eMASCO's terms forbid copying
it for commercial use, so only titles, codes, the salary guide and labels are kept, each linked to its eMASCO page.

**After Form 3 (Form 4 packages and Kolej Vokasional)**: two institutions, KPM (5 school packages) and KV (45 courses).
The 86 colleges are stored as campuses of their courses ("KV Kluang, Johor"), not as institutions. KV data comes from the
SPSKT4 portal through the snapshot `services/catalogue/src/seed/data/form4-kv.json`; the packages are in
`services/catalogue/src/seed/form4/school-packages.ts` and are updated by hand when KPM issues a new circular.
Everything is loaded as drafts; an admin reviews and publishes.

Yearly refresh, without commands: from 1 July the catalogue service reads the portal by itself (one page a week until the
new session opens, the next day after a failure) and keeps the result in `after_form3_reading`. The admin home page shows a
reminder; the Import tab of Kolej Vokasional lists what changed and turns it into drafts. Drafts edited by an admin are left
alone, published records get a change to approve, and courses no longer offered are only listed. If the entry conditions on
the portal changed, KV requirements are not written until `kv-rules.ts` is updated. The school packages follow PDF circulars
without a fixed address, so an admin is reminded each July to read them and confirms on the KPM Import tab.

The same can be done by command (`pnpm --filter @edulaunch/catalogue-service <command>`): `form4:collect` updates the snapshot
file that new installations start from, `form4:check` shows what loading that file would change, `form4:load` makes the drafts.

**after_form3_reading**: each reading of the portal or check of the circulars. `source` (kv, kpm); `status` (running, done,
not_open, failed); `pages_read`; `snapshot`; `error`; `started_at`; `finished_at`; `loaded_at` (its drafts were made, or it
changed nothing).

**masco_release**: the edition loaded. `edition` (MASCO 2020); `source`; `url`; `retrieved_at`.

**masco_unit_group**: a 4-digit unit group. `code`; `title`; `title_en`; `critical` (KESUMA's critical occupation
label); `salaries` (starting-salary guide by qualification, as KESUMA lists it: Diploma and Ijazah only).

**masco_occupation**: a 6-digit occupation in a unit group. `code`; `unit_code`; `title`; `title_en`; `tvet`.

**masco_occupation_nec**: the fields of study (NEC codes) eMASCO links to an occupation. `occupation_code`;
`nec_code` (indexed, used for "careers from this programme's field").

### Ask AI (`content`)

**knowledge_chunk**: one passage Ask AI can quote. `source_kind` (programme, institution or career); `source_key`;
`part` (0 = facts, 1+ = entry requirements); `title`; `url` (our page); `official_url`; `chunk_text`; `embedding`
(768 numbers from EmbeddingGemma, pgvector, HNSW index); `search` (words, for keyword search). Rebuilt in full from
published catalogue data only (`pnpm ai:index`, or the admin route `POST /knowledge/rebuild`).

**knowledge_build**: one rebuild. `started_at`; `finished_at`; `chunks`; `error`.

**ask_log**: one question, for evaluation. `asked_at`; `lang`; `question` (personal data and self-harm questions are
stored only as their category); `source_keys`; `grounded`; `latency_ms`. No account id.

### ePanduan import (`content`)

**import_run**: one read of an institution's programmes. `institution_code`; `status`; `current_category`;
`pages_read`; `found`; `error`; `requested_by`; `started_at`; `finished_at`.

**import_program**: a programme a run found. `run_id`; `code`; `data` (cleaned values).

**import_requirement**: Syarat Khas of a programme in one category. `code`; `jenprog` (the ePanduan list, spm or
stpm, kept under its ePanduan name); `category`; `status`; `special_text`; `read_at`.

**import_seen**: the updates an admin has hidden from the home page. `institution_code`; `keys` (programme code and kind
of change); `seen_at`.

### Skills courses (`content`)

Read once a week from JPK's public lists on MySPIKE; nothing is typed in by hand.

**skill_run**: one reading of the list. `status`; `requested_by` (null when the service read it by itself); `pages`;
`pages_read`; `found`; `added`; `removed`; `error`; `started_at`; `finished_at`.

**skill_programme**: a course at one level as last read. `name`; `level` (1 to 3 SKM, 4 DKM, 5 DLKM); `codes` (NOSS);
`centres` (accredited centres that teach it).

**noss_industry**: the industry of a NOSS. `code`; `division` (MSIC 2008); `industry`.

**course_field**: the field of study of a skills or Kolej Vokasional course. `name`; `field_key` (null when none fits);
`method` (ai, or admin when corrected; the AI never replaces an admin's choice); `decided_at`.

**related_field**: the other fields a diploma, certificate, skills or Kolej Vokasional course also prepares for (a computer
science diploma: software engineering, cyber security). `kind` (programme, course); `name`; `field_keys` (empty: none);
`method`; `decided_at`. Asked of the AI once for each name, never while a student waits.

### Weekly jobs (`catalogue`)

**job_run**: when a weekly job last finished. `name`; `finished_at`.

### Notifications (`engagement`, not used)

Student notices were removed on 31 Dec 2026. The tables `notification` and `result_release`, and `student.notification_prefs`, are kept but nothing reads or writes them.

**notification**: `account_id`; `program_id`; `notification_type`; `message`; `read_at`.

Support tickets and contact-form messages were removed on 21 Dec 2026 (migration `0003_drop_support`).

## Changes from the earlier design (November 2026)

| Before | Now | Why |
|---|---|---|
| `requirement`, `requirement_rule` | `entry_requirement`, `requirement_condition` | Names from the lecturer's diagram |
| `subject_id` and `subject_ids[]` on a rule | `condition_subject` | One place for the subjects a line names; a list in a column cannot be joined or checked |
| `group_no`, `rule_type`, `evidence_quote` | `or_group`, `condition_type`, `official_text` | Say what they mean |
| `upu_code` | `program_code` | The code is JPT's, used beyond UPU |
| `assessment.answers` (one JSON field) | `question` + `assessment` (one row per answer) | Answers can be queried and the test can change version |
| `roadmap` + `roadmap_step` | `roadmap_step` | A student has one plan; the header held nothing else |
| `merit_formula` | removed | UPU formulas are fixed; kept in code |
| `data_source`, `extraction_draft`, `content_chunk` | removed | The first page crawler, replaced by the ePanduan import |
| `epanduan_run`, `epanduan_found`, `epanduan_requirement` | `import_run`, `import_program`, `import_requirement` | Named for what they hold |
| `source_id` on four catalogue tables | removed | Pointed at the removed crawler table; requirements keep `source_url` |
| `read_confidence` | `ocr_confidence` | Says where the number comes from |
