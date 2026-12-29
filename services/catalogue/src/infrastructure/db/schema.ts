import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, numeric, pgSchema, primaryKey, real, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import type { KvSnapshot } from '../../seed/form4/kv-snapshot.js';

/**
 * Tables owned by the catalogue service. IDs that point to other services
 * (data sources, admin users) are stored as plain UUIDs without foreign keys.
 */
export const catalogue = pgSchema('catalogue');

const id = () => uuid('id').primaryKey().default(sql`gen_random_uuid()`);
const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const reviewStatus = catalogue.enum('review_status', ['draft', 'in_review', 'returned', 'published', 'archived']);
export const studyLevel = catalogue.enum('study_level', ['form4_stream', 'certificate', 'skills', 'foundation', 'matriculation', 'stpm', 'diploma', 'degree']);
export const conditionTypeEnum = catalogue.enum('condition_type', ['min_grade', 'min_credits', 'min_cgpa', 'min_muet', 'key_subject', 'subjects_from_list', 'declaration', 'note', 'related_field']);

export const institutions = catalogue.table('institution', {
  id: id(),
  name: text('institution_name').notNull(),
  shortName: text('short_name'),
  type: text('institution_type').notNull(),
  websiteUrl: text('website_url'),
  /** Negeri (state or federal territory). */
  state: text('state'),
  /** Its code on JPT ePanduan (UC for UTeM), to find its programmes there. Politeknik and Kolej Komuniti share one. */
  epanduanCode: text('epanduan_code'),
  /** A delete waiting for a second admin, because students can see some of its programmes. */
  deletionRequestedBy: uuid('deletion_requested_by'),
  deletionRequestedAt: timestamp('deletion_requested_at', { withTimezone: true }),
  ...timestamps,
});

/** Where an institution publishes its programmes: website, programme page, prospectus PDFs, its ePanduan code. */
export const institutionSources = catalogue.table('institution_source', {
  id: id(),
  institutionId: uuid('institution_id').notNull().references(() => institutions.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  url: text('url').notNull(),
  label: text('label'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const fields = catalogue.table('field', {
  id: id(),
  parentId: uuid('parent_field_id'),
  /** Bahasa Melayu name (default). */
  name: text('field_name').notNull(),
  nameEn: text('field_name_en'),
  riasecWeights: jsonb('riasec_weights').$type<Record<'R' | 'I' | 'A' | 'S' | 'E' | 'C', number>>(),
});

export const subjects = catalogue.table('subject', {
  id: id(),
  /** Official (Bahasa Melayu) subject name. */
  name: text('subject_name').notNull(),
  nameEn: text('subject_name_en'),
  aliases: text('aliases').array().notNull().default(sql`'{}'`),
  category: text('category'),
  qualification: text('qualification').notNull(),
  isMandatory: boolean('is_mandatory').notNull().default(false),
});

/**
 * National Education Code (NEC) fields, the 4-digit codes used by JPT and MQA (for example 0712 Electricity and energy).
 * `field_id` is the broad EduLaunch field it suggests for recommendations.
 */
export const necFields = catalogue.table('nec_field', {
  code: text('code').primaryKey(),
  name: text('name').notNull(),
  /** EduLaunch's Malay translation; NEC 2020 is published in English only, and `name` stays the official name. */
  nameMs: text('name_ms'),
  fieldId: uuid('field_id').references(() => fields.id),
});

/**
 * Every study option. `study_level = form4_stream` is what follows Form 3: a subject package at a school (its
 * institution is optional) or a Kolej Vokasional course (its institution is the college).
 */
export const programs = catalogue.table('program', {
  id: id(),
  institutionId: uuid('institution_id').references(() => institutions.id, { onDelete: 'cascade' }),
  name: text('program_name').notNull(),
  studyLevel: studyLevel('study_level').notNull(),
  durationSemesters: integer('duration_semesters'),
  /** Programme code used by JPT / UPU, for example UC6522001. */
  programCode: text('program_code').unique(),
  /** The university's own code, for example BELG. */
  internalCode: text('internal_code'),
  faculty: text('faculty'),
  necCode: text('nec_code').references(() => necFields.code),
  /** conventional, work_based (2U2I / 3U1I) or distance. */
  studyMode: text('study_mode'),
  /** Every campus the programme is offered at, as the official source lists them ("UTM Johor Bahru, Johor"). */
  campuses: text('campuses').array().notNull().default(sql`'{}'::text[]`),
  hasInterview: boolean('has_interview').notNull().default(false),
  isStem: boolean('is_stem').notNull().default(false),
  isTvet: boolean('is_tvet').notNull().default(false),
  /** Open to Bumiputera applicants only (for example some foundation programmes). */
  bumiputeraOnly: boolean('bumiputera_only').notNull().default(false),
  /** Awarded jointly with another university. */
  jointDegree: boolean('joint_degree').notNull().default(false),
  /** A feeder programme (it leads to a set degree, for example a foundation for one university). */
  feeder: boolean('feeder').notNull().default(false),
  /** Careers the programme leads to, one per item (used for career matching). */
  careers: text('careers').array().notNull().default(sql`'{}'::text[]`),
  /** Fees as the official source states them (often "set by the university"). */
  fees: text('fees'),
  /** Anything else the official source notes about the programme. */
  note: text('note'),
  sourceUrl: text('source_url'),
  /**
   * A change to a published programme waiting for approval: the whole proposed version, its review status
   * (draft, in_review, returned), who prepared it and why it was returned. Students keep seeing the columns above.
   */
  pendingChanges: jsonb('pending_changes'),
  pendingStatus: text('pending_status'),
  pendingPreparedBy: uuid('pending_prepared_by'),
  pendingReturnReason: text('pending_return_reason'),
  publishStatus: reviewStatus('publish_status').notNull().default('draft'),
  /** Admin user IDs (auth service). Null for programmes loaded from the seed. */
  preparedBy: uuid('prepared_by'),
  approvedBy: uuid('approved_by'),
  returnReason: text('return_reason'),
  ...timestamps,
});

export const programFields = catalogue.table(
  'program_field',
  {
    programId: uuid('program_id').notNull().references(() => programs.id, { onDelete: 'cascade' }),
    fieldId: uuid('field_id').notNull().references(() => fields.id),
  },
  (t) => [primaryKey({ columns: [t.programId, t.fieldId] })],
);

export const programPathways = catalogue.table(
  'program_pathway',
  {
    fromProgramId: uuid('from_program_id').notNull().references(() => programs.id, { onDelete: 'cascade' }),
    toProgramId: uuid('to_program_id').notNull().references(() => programs.id, { onDelete: 'cascade' }),
    conditionText: text('condition_text'),
    minCgpa: numeric('min_cgpa', { precision: 3, scale: 2 }),
    },
  (t) => [primaryKey({ columns: [t.fromProgramId, t.toProgramId] })],
);

/** The entry requirements of one programme for one entry route, as versions an admin publishes. */
export const requirements = catalogue.table('entry_requirement', {
  id: id(),
  programId: uuid('program_id').notNull().references(() => programs.id, { onDelete: 'cascade' }),
  /** The official page or document the rules were taken from, until sources are registered in the content service. */
  sourceUrl: text('source_url'),
  preparedBy: uuid('prepared_by').notNull(),
  approvedBy: uuid('approved_by'),
  entryRoute: text('entry_route').notNull(),
  /** The official candidate category the rules were written from (ePanduan, e.g. "stpm:S"). */
  sourceCategory: text('source_category'),
  versionNo: integer('version_no').notNull(),
  reviewStatus: reviewStatus('review_status').notNull().default('draft'),
  returnReason: text('return_reason'),
  effectiveFrom: date('effective_from'),
  ...timestamps,
});

/**
 * One line of an entry requirement (as on ePanduan): its part (Syarat Am / Khas), section heading, what it checks
 * (condition_type with min_grade / min_value / min_count) and the official sentence. Lines sharing an or_group are
 * alternatives (ATAU); the subjects a line names are in condition_subject.
 */
export const requirementConditions = catalogue.table('requirement_condition', {
  id: id(),
  requirementId: uuid('requirement_id').notNull().references(() => requirements.id, { onDelete: 'cascade' }),
  orGroup: integer('or_group').notNull(),
  conditionType: conditionTypeEnum('condition_type').notNull(),
  fieldId: uuid('field_id').references(() => fields.id),
  minGrade: text('min_grade'),
  minValue: numeric('min_value', { precision: 5, scale: 2 }),
  officialText: text('official_text'),
  /** Syarat Am (general) or Syarat Khas (special). */
  part: text('part').notNull().default('special'),
  /** The heading the line sits under in the source: SPM, STPM, MUET, Matrikulasi / Asasi, Diploma… */
  section: text('section'),
  /** subjects_from_list: how many of the line's subjects must reach min_grade. */
  minCount: integer('min_count'),
  /** Order of the line within its part and group. */
  position: integer('position').notNull().default(0),
});

/**
 * The subjects a requirement line names: the one subject of a grade line, or the list of an "N subjects from this
 * list" line, in the order the official text lists them.
 */
export const conditionSubjects = catalogue.table(
  'condition_subject',
  {
    conditionId: uuid('condition_id')
      .notNull()
      .references(() => requirementConditions.id, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id),
    position: integer('position').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.conditionId, t.subjectId] }), index('condition_subject_subject_idx').on(t.subjectId)],
);

/**
 * The entry routes a programme takes candidates from (spm, stpm, matrikulasi, diploma, dkm, dvm…), as the official
 * source lists them (`source_category`: the ePanduan candidate category, e.g. "stpm:S"). Recommendations filter on
 * this before any requirement rule is written; the rules themselves stay in `requirement` per route.
 */
/**
 * The NEC fields a "diploma in a related field" line accepts (related_field), in the order the source lists them.
 * A code ending in 0 stands for its whole group (0610: every 061x code).
 */
export const conditionNecs = catalogue.table(
  'condition_nec',
  {
    conditionId: uuid('condition_id')
      .notNull()
      .references(() => requirementConditions.id, { onDelete: 'cascade' }),
    necCode: text('nec_code')
      .notNull()
      .references(() => necFields.code),
    position: integer('position').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.conditionId, t.necCode] })],
);

export const programEntryRoutes = catalogue.table(
  'program_entry_route',
  {
    id: id(),
    programId: uuid('program_id')
      .notNull()
      .references(() => programs.id, { onDelete: 'cascade' }),
    entryRoute: text('entry_route').notNull(),
    sourceCategory: text('source_category'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique('program_entry_route_unique').on(t.programId, t.entryRoute, t.sourceCategory), index('program_entry_route_route_idx').on(t.entryRoute)],
);

export const admissionStats = catalogue.table('admission_stat', {
  id: id(),
  programId: uuid('program_id').notNull().references(() => programs.id, { onDelete: 'cascade' }),
  intakeYear: integer('intake_year').notNull(),
  lowestMerit: numeric('lowest_merit', { precision: 6, scale: 2 }),
  averageMerit: numeric('average_merit', { precision: 6, scale: 2 }),
  applicants: integer('applicants'),
  places: integer('places'),
});

export const careers = catalogue.table('career', {
  id: id(),
  fieldId: uuid('field_id').notNull().references(() => fields.id),
  title: text('career_title').notNull(),
  description: text('description'),
  minStudyLevel: studyLevel('min_study_level').notNull(),
  outlookNote: text('outlook_note'),
});

/**
 * MASCO 2020 (Malaysia Standard Classification of Occupations), from KESUMA's eMASCO portal: official reference data,
 * loaded from a snapshot (services/catalogue/src/seed/data/masco-2020.json). Careers for a programme come from the
 * NEC fields eMASCO links each occupation to. Descriptions stay on eMASCO; students follow the link.
 */
export const mascoReleases = catalogue.table('masco_release', {
  edition: text('edition').primaryKey(),
  source: text('source').notNull(),
  url: text('url').notNull(),
  retrievedAt: date('retrieved_at').notNull(),
});

/** A unit group (4 digits), with KESUMA's starting-salary guide by qualification and the "critical occupation" label. */
export const mascoUnitGroups = catalogue.table('masco_unit_group', {
  code: text('code').primaryKey(),
  title: text('title').notNull(),
  titleEn: text('title_en'),
  critical: boolean('critical').notNull().default(false),
  /** As the guide writes it, e.g. [{ qualification: "Diploma", amount: 2950 }]. */
  salaries: jsonb('salaries').$type<Array<{ qualification: string; amount: number }>>().notNull().default(sql`'[]'::jsonb`),
});

/** An occupation (4 digits, dash, 2 digits). */
export const mascoOccupations = catalogue.table('masco_occupation', {
  code: text('code').primaryKey(),
  unitCode: text('unit_code')
    .notNull()
    .references(() => mascoUnitGroups.code, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  titleEn: text('title_en'),
  tvet: boolean('tvet').notNull().default(false),
});

/** The NEC fields of study eMASCO links an occupation to (no foreign key: eMASCO may name a code we do not list). */
export const mascoOccupationNecs = catalogue.table(
  'masco_occupation_nec',
  {
    occupationCode: text('occupation_code')
      .notNull()
      .references(() => mascoOccupations.code, { onDelete: 'cascade' }),
    necCode: text('nec_code').notNull(),
  },
  (t) => [primaryKey({ columns: [t.occupationCode, t.necCode] }), index('masco_occupation_nec_code_idx').on(t.necCode)],
);

export const careerDraftStatus = catalogue.enum('career_draft_status', ['pending', 'approved', 'rejected']);

/**
 * Careers for an NEC field eMASCO links no occupation to (often a "not further defined" code). The text model ranks
 * the occupations of the nearest narrow field against the field and its programmes; an admin approves the ones that
 * fit. Only approved rows are shown to students, labelled as chosen by EduLaunch from MASCO, not as eMASCO's links.
 */
export const careerDrafts = catalogue.table(
  'career_draft',
  {
    necCode: text('nec_code').notNull(),
    occupationCode: text('occupation_code')
      .notNull()
      .references(() => mascoOccupations.code, { onDelete: 'cascade' }),
    /** Similarity from the text model (higher fits better); for ordering only. */
    score: real('score').notNull(),
    status: careerDraftStatus('status').notNull().default('pending'),
    preparedAt: timestamp('prepared_at', { withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.necCode, t.occupationCode] })],
);

/** When a job the service runs by itself last finished (for example the weekly search for careers). */
export const jobRuns = catalogue.table('job_run', {
  name: text('name').primaryKey(),
  finishedAt: timestamp('finished_at', { withTimezone: true }).notNull(),
});

/**
 * Each time the data for the choices after Form 3 was looked at. `kv`: a reading of KPM's Kolej Vokasional portal, by the
 * service itself each July or when an admin asks, with what it said (not_open: the next session is not up yet).
 * `kpm`: an admin read the circulars on the school packages. `loaded_at`: its drafts were made, or it changed nothing.
 */
export const afterForm3Readings = catalogue.table(
  'after_form3_reading',
  {
    id: id(),
    source: text('source').$type<'kv' | 'kpm'>().notNull(),
    status: text('status').$type<'running' | 'done' | 'not_open' | 'failed'>().notNull(),
    pagesRead: integer('pages_read').notNull().default(0),
    snapshot: jsonb('snapshot').$type<KvSnapshot>(),
    error: text('error'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    loadedAt: timestamp('loaded_at', { withTimezone: true }),
  },
  // One reading of a source at a time.
  (t) => [uniqueIndex('after_form3_reading_running').on(t.source).where(sql`${t.status} = 'running'`)],
);

export const translationStatus = catalogue.enum('translation_status', ['missing', 'pending', 'approved', 'rejected']);

/**
 * The other language for text official sources write in one language only (programme names, careers, notes, fees, requirement sentences), one
 * row per distinct text, so a sentence used by 800 requirements is translated once. Most sources are in BM and get
 * English; a source in English gets BM. The source text stays the official one. `method`: rules (reviewed glossary),
 * ai (local model, kept only when every number and grade survived) or admin (a correction, never replaced).
 */
export const translations = catalogue.table('translation', {
  id: id(),
  kind: text('kind').$type<'programme_name' | 'requirement' | 'career' | 'detail'>().notNull(),
  source: text('source_text').notNull().unique(),
  sourceLanguage: text('source_language').$type<'ms' | 'en'>().notNull().default('ms'),
  /** In the other language than `sourceLanguage` (the column is named for the usual case, BM to English). */
  translated: text('text_en'),
  method: text('method').$type<'rules' | 'ai' | 'admin'>(),
  status: translationStatus('status').notNull(),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  ...timestamps,
});

export const activities = catalogue.table('activity', {
  id: id(),
  fieldId: uuid('field_id').notNull().references(() => fields.id),
  title: text('activity_title').notNull(),
  titleEn: text('activity_title_en'),
  type: text('activity_type').notNull(),
  summary: text('summary'),
  summaryEn: text('summary_en'),
  minutes: integer('minutes'),
  /** Bilingual steps: each a question with options, the right option and why. */
  content: jsonb('content').$type<ActivityContent>(),
});

export interface Bilingual {
  ms: string;
  en: string;
}
export interface ActivityStep {
  prompt: Bilingual;
  options: Bilingual[];
  answer: number;
  explain: Bilingual;
}
export interface ActivityContent {
  intro: Bilingual;
  steps: ActivityStep[];
  outro: Bilingual;
}
