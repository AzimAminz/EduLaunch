import 'server-only';
import { EntryRoutes, InstitutionSourceKinds, InstitutionTypes, MalaysianStates, ConditionType, StudyLevel, StudyModes } from '@edulaunch/contracts';
import { z } from 'zod';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://127.0.0.1:4000';

/** A refusal from the catalogue service, by its error code (forbidden, draft_exists, invalid_rule…). */
export class AdminApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Calls the catalogue service through the gateway as the signed-in admin. Never cached. */
const call = <T extends z.ZodType>(token: string, path: string, schema: T, init: RequestInit = {}) => callService('catalogue', token, path, schema, init);

/** Calls a service ('catalogue' or 'content') through the gateway as the signed-in admin. Never cached. */
async function callService<T extends z.ZodType>(service: 'catalogue' | 'content', token: string, path: string, schema: T, init: RequestInit = {}): Promise<z.infer<T>> {
  let res: Response;
  try {
    res = await fetchService(service, token, path, init);
  } catch {
    // The gateway (or the service behind it) did not answer at all.
    throw new AdminApiError('service_unavailable', 503, `The ${service} service did not answer for ${path}`);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new AdminApiError(body?.code ?? (res.status >= 502 ? 'service_unavailable' : 'generic'), res.status, body?.message ?? `Request failed (${res.status}) for ${path}`);
  }
  if (res.status === 204) return undefined as z.infer<T>;
  return schema.parse(await res.json());
}

const fetchService = (service: 'catalogue' | 'content', token: string, path: string, init: RequestInit) =>
  fetch(`${GATEWAY_URL}/api/${service}${path}`, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });

const send = (body: unknown, method = 'POST'): RequestInit => ({ method, body: JSON.stringify(body) });

/** Where a record stands: an admin prepares it, then publishes it. Nothing waits for a second person. */
export const ReviewStatus = z.enum(['draft', 'published', 'archived']);
export type ReviewStatus = z.infer<typeof ReviewStatus>;
/** As stored: records from before one-step publishing may still say "in review" or "returned"; both are drafts. */
const StoredStatus = z.enum(['draft', 'in_review', 'returned', 'published', 'archived']).transform((s): ReviewStatus => (s === 'in_review' || s === 'returned' ? 'draft' : s));
/** A change to a published programme that students do not see yet. */
const PendingStatus = z
  .enum(['draft', 'in_review', 'returned'])
  .nullable()
  .transform((s) => (s ? ('draft' as const) : null));

/** What waits to be published: programmes students cannot see, and published ones with newer drafts. */
export const getUnpublished = (token: string) => call(token, '/admin/unpublished', z.object({ drafts: z.number(), changes: z.number() }));

const ProgrammeRow = z.object({
  id: z.uuid(),
  name: z.string(),
  studyLevel: StudyLevel,
  institutionName: z.string().nullable(),
  institutionShortName: z.string().nullable().default(null),
  status: StoredStatus,
  pendingStatus: PendingStatus,
  programCode: z.string().nullable(),
  /** What the programme still lacks: a field (careers), a duration, or any requirement at all. */
  missing: z.array(z.enum(['nec', 'duration', 'requirements'])),
  updatedAt: z.coerce.date(),
  publishedRoutes: z.array(z.string()),
  openDrafts: z.number(),
  /** The newest average merit from ePanduan, when it shows one. */
  averageMerit: z.object({ intakeYear: z.number(), value: z.number() }).nullable().default(null),
  /** Campuses as ePanduan writes them ("Gombak, Selangor"). */
  campuses: z.array(z.string()).default([]),
  faculty: z.string().nullable().default(null),
});
export type ProgrammeRow = z.infer<typeof ProgrammeRow>;

export const ProgrammeSorts = ['name', 'code', 'institution', 'level', 'status', 'updated'] as const;
/** Requirements of a programme: none written, drafts waiting, or at least one published. */
export const RequirementFilters = ['none', 'drafts', 'published'] as const;
export type RequirementFilter = (typeof RequirementFilters)[number];
export type ProgrammeSort = (typeof ProgrammeSorts)[number];

export interface ProgrammeQuery {
  query?: string;
  status?: ReviewStatus;
  institutionId?: string;
  /** Published programmes without any published requirement. */
  missingRequirements?: boolean;
  /** Published programmes with changes or requirement drafts students do not see yet. */
  withChanges?: boolean;
  /** Programmes with text that has no wording in the other language yet. */
  untranslated?: boolean;
  level?: StudyLevel;
  campus?: string;
  /** A state, as the facets give it ("WP Kuala Lumpur"). */
  state?: string;
  faculty?: string;
  requirements?: RequirementFilter;
  sort?: ProgrammeSort;
  direction?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export function listProgrammes(token: string, q: ProgrammeQuery) {
  const params = new URLSearchParams();
  if (q.query) params.set('q', q.query);
  if (q.status) params.set('status', q.status);
  if (q.institutionId) params.set('institutionId', q.institutionId);
  if (q.missingRequirements) params.set('missingRequirements', 'true');
  if (q.withChanges) params.set('withChanges', 'true');
  if (q.untranslated) params.set('untranslated', 'true');
  if (q.level) params.set('level', q.level);
  if (q.campus) params.set('campus', q.campus);
  if (q.state) params.set('state', q.state);
  if (q.faculty) params.set('faculty', q.faculty);
  if (q.requirements) params.set('requirements', q.requirements);
  if (q.sort) params.set('sort', q.sort);
  if (q.direction) params.set('direction', q.direction);
  params.set('page', String(q.page ?? 1));
  params.set('pageSize', String(q.pageSize ?? 20));
  return call(token, `/admin/programmes?${params}`, z.object({ items: z.array(ProgrammeRow), total: z.number(), page: z.number(), pageSize: z.number() }));
}

/** What programmes (of one institution, or all) can be filtered by: levels, states, campuses, faculties, with how many each. */
const Facet = z.array(z.object({ value: z.string(), count: z.number() }));
export const getProgrammeFacets = (token: string, institutionId?: string) =>
  call(token, `/admin/programmes/facets${institutionId ? `?institutionId=${encodeURIComponent(institutionId)}` : ''}`, z.object({ levels: Facet, states: Facet.default([]), campuses: Facet, faculties: Facet }));

/** How many programmes each tab of the list shows under the same search and dropdowns, in one request. */
export function getProgrammeCounts(token: string, q: Pick<ProgrammeQuery, 'query' | 'institutionId' | 'level' | 'campus' | 'state' | 'faculty' | 'requirements'>) {
  const params = new URLSearchParams();
  if (q.query) params.set('q', q.query);
  if (q.institutionId) params.set('institutionId', q.institutionId);
  if (q.level) params.set('level', q.level);
  if (q.campus) params.set('campus', q.campus);
  if (q.state) params.set('state', q.state);
  if (q.faculty) params.set('faculty', q.faculty);
  if (q.requirements) params.set('requirements', q.requirements);
  return call(
    token,
    `/admin/programmes/counts?${params}`,
    z.object({ all: z.number(), byStatus: z.record(z.string(), z.number()), withChanges: z.number(), missingRequirements: z.number(), untranslated: z.number() }),
  );
}

const RequirementVersion = z.object({
  id: z.uuid(),
  entryRoute: z.string(),
  /** The ePanduan candidate category it is for (stpm:S), null when written without one. */
  sourceCategory: z.string().nullable().default(null),
  versionNo: z.number(),
  status: StoredStatus,
  preparedBy: z.uuid(),
  updatedAt: z.coerce.date(),
});
export type RequirementVersion = z.infer<typeof RequirementVersion>;

/** The standard details every programme has (as JPT and university prospectuses publish them). */
const ProgrammeFacts = z.object({
  programCode: z.string().nullable(),
  internalCode: z.string().nullable(),
  faculty: z.string().nullable(),
  necCode: z.string().nullable(),
  studyMode: z.enum(StudyModes).nullable(),
  campuses: z.array(z.string()).default([]),
  hasInterview: z.boolean(),
  isStem: z.boolean(),
  isTvet: z.boolean(),
  bumiputeraOnly: z.boolean(),
  jointDegree: z.boolean().default(false),
  feeder: z.boolean().default(false),
  careers: z.array(z.string()).default([]),
  fees: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  sourceUrl: z.string().nullable(),
});
export type ProgrammeFacts = z.infer<typeof ProgrammeFacts>;

/** The whole changed version of a published programme, not published yet. */
const PendingDetails = ProgrammeFacts.extend({
  institutionId: z.uuid().nullable(),
  name: z.string(),
  studyLevel: StudyLevel,
  durationSemesters: z.number().nullable(),
  fieldIds: z.array(z.uuid()),
});
export type PendingDetails = z.infer<typeof PendingDetails>;

const ProgrammeDetail = ProgrammeFacts.extend({
  pendingChanges: PendingDetails.nullable(),
  pendingStatus: PendingStatus,
  pendingPreparedBy: z.uuid().nullable(),
  id: z.uuid(),
  name: z.string(),
  studyLevel: StudyLevel,
  durationSemesters: z.number().nullable(),
  institutionId: z.uuid().nullable(),
  institutionName: z.string().nullable(),
  status: StoredStatus,
  preparedBy: z.uuid().nullable(),
  approvedBy: z.uuid().nullable(),
  updatedAt: z.coerce.date(),
  fieldIds: z.array(z.uuid()),
  requirements: z.array(RequirementVersion),
  entryRoutes: z.array(z.string()).default([]),
  /** Each entry route with the ePanduan category it came from. */
  entryRouteRows: z.array(z.object({ entryRoute: z.string(), sourceCategory: z.string().nullable() })).default([]),
  /** The newest average merit an official source published. */
  averageMerit: z.object({ intakeYear: z.number(), value: z.number() }).nullable().default(null),
});
export type ProgrammeDetail = z.infer<typeof ProgrammeDetail>;

export const getProgrammeDetail = (token: string, id: string) => call(token, `/admin/programmes/${encodeURIComponent(id)}`, ProgrammeDetail);

export const AdminRule = z.object({
  orGroup: z.number(),
  conditionType: ConditionType,
  subjectId: z.uuid().nullable(),
  minGrade: z.string().nullable(),
  minValue: z.coerce.number().nullable(),
  officialText: z.string().nullable(),
  part: z.enum(['general', 'special']).default('special'),
  section: z.string().nullable().default(null),
  subjectIds: z.array(z.uuid()).default([]),
  minCount: z.number().nullable().default(null),
  necCodes: z.array(z.string()).default([]),
  position: z.number().default(0),
});
export type AdminRule = z.infer<typeof AdminRule>;

const RequirementDetail = z.object({
  id: z.uuid(),
  programmeId: z.uuid(),
  programmeName: z.string(),
  studyLevel: StudyLevel,
  institutionName: z.string().nullable(),
  entryRoute: z.enum(EntryRoutes),
  versionNo: z.number(),
  status: StoredStatus,
  preparedBy: z.uuid(),
  approvedBy: z.uuid().nullable(),
  sourceUrl: z.string().nullable(),
  sourceCategory: z.string().nullable().default(null),
  updatedAt: z.coerce.date(),
  /** Older catalogue versions do not send it. */
  createdAt: z.coerce.date().optional(),
  rules: z.array(AdminRule),
  previous: z.object({ versionNo: z.number(), sourceUrl: z.string().nullable(), rules: z.array(AdminRule) }).nullable(),
});
export type RequirementDetail = z.infer<typeof RequirementDetail>;

export const getRequirementDetail = (token: string, id: string) => call(token, `/admin/requirements/${encodeURIComponent(id)}`, RequirementDetail);

const Saved = z.object({ id: z.uuid() });
const Status = z.object({ status: z.string() });

export interface InstitutionBody {
  name: string;
  shortName: string | null;
  type: (typeof InstitutionTypes)[number];
  websiteUrl: string | null;
  state: (typeof MalaysianStates)[number] | null;
  epanduanCode: string | null;
}

export const createInstitution = (token: string, body: InstitutionBody) => call(token, '/institutions', Saved, send(body));
/** Deletes the institution and everything under it; `confirm` is its name as the admin typed it. */
export const deleteInstitution = (token: string, id: string, confirm: string) => call(token, `/institutions/${encodeURIComponent(id)}/deletion`, z.undefined(), send({ confirm }));
export const addInstitutionSource = (token: string, id: string, body: { kind: (typeof InstitutionSourceKinds)[number]; url: string; label: string | null }) =>
  call(token, `/institutions/${encodeURIComponent(id)}/sources`, Saved, send(body));
export const removeInstitutionSource = (token: string, id: string, sourceId: string) =>
  call(token, `/institutions/${encodeURIComponent(id)}/sources/${encodeURIComponent(sourceId)}`, z.undefined(), { method: 'DELETE' });
export const updateInstitution = (token: string, id: string, body: InstitutionBody) => call(token, `/institutions/${encodeURIComponent(id)}`, Saved, send(body, 'PATCH'));

export type ProgrammeBody = ProgrammeFacts & {
  name: string;
  durationSemesters: number | null;
  fieldIds: string[];
};

export const createProgramme = (token: string, body: ProgrammeBody & { institutionId: string | null; studyLevel: z.infer<typeof StudyLevel> }) =>
  call(token, '/programmes', Saved, send(body));
/** Institution and level only change while the programme has never been published. */
export const updateProgramme = (token: string, id: string, body: ProgrammeBody & { institutionId?: string | null; studyLevel?: z.infer<typeof StudyLevel> }) =>
  call(token, `/programmes/${encodeURIComponent(id)}`, Status, send(body, 'PATCH'));

export type ProgrammeStatusAction = 'discard' | 'archive' | 'reopen' | 'unpublish';

export const deleteProgramme = (token: string, id: string) => call(token, `/programmes/${encodeURIComponent(id)}`, z.undefined(), { method: 'DELETE' });
export const changeProgrammeStatus = (token: string, id: string, action: ProgrammeStatusAction) => call(token, `/programmes/${encodeURIComponent(id)}/status`, Status, send({ action }));
/** Publishes programmes (at most 50 at a time), each with its changes and its requirement drafts. */
export const publishProgrammes = (token: string, ids: string[]) =>
  call(
    token,
    '/programmes/publish',
    z.object({ published: z.array(z.uuid()), failed: z.array(z.object({ id: z.uuid(), code: z.string() })), requirements: z.number(), requirementsLeft: z.number() }),
    send({ ids }),
  );

export const createRequirementDraft = (token: string, body: { programId: string; entryRoute: string; sourceCategory: string | null }) =>
  call(token, '/requirements', z.object({ id: z.uuid(), versionNo: z.number() }), send(body));
export const saveRequirementDraft = (
  token: string,
  id: string,
  body: { sourceUrl: string | null; sourceCategory: string | null; rules: Array<Omit<AdminRule, 'officialText'> & { officialText: string }> },
) =>
  call(token, `/requirements/${encodeURIComponent(id)}`, Status, send(body, 'PUT'));
export const publishRequirement = (token: string, id: string) => call(token, `/requirements/${encodeURIComponent(id)}/publish`, Status, { method: 'POST' });
/** "Use for other programmes": new drafts in other programmes of the same institution (each published as usual). */
export const copyRequirement = (token: string, id: string, body: { programIds: string[]; part: 'general' | 'all' }) =>
  call(
    token,
    `/requirements/${encodeURIComponent(id)}/copy`,
    z.object({
      created: z.array(z.object({ programId: z.uuid(), id: z.uuid(), versionNo: z.number() })),
      skipped: z.array(z.object({ programId: z.uuid(), reason: z.enum(['not_found', 'same_programme', 'other_institution', 'draft_exists']) })),
    }),
    send(body),
  );
export const discardRequirementDraft = (token: string, id: string) => call(token, `/requirements/${encodeURIComponent(id)}`, z.undefined(), { method: 'DELETE' });

const AdminInstitution = z.object({
  id: z.uuid(),
  name: z.string(),
  shortName: z.string().nullable(),
  type: z.string(),
  websiteUrl: z.string().nullable(),
  state: z.string().nullable(),
  epanduanCode: z.string().nullable(),
  programmes: z.number(),
  published: z.number(),
  open: z.number(),
  /** Campuses the programmes are offered at, as the official source writes them ("Kampus Induk, Melaka"). */
  campuses: z.array(z.string()).default([]),
});
export type AdminInstitution = z.infer<typeof AdminInstitution>;

const InstitutionDetail = AdminInstitution.extend({
  archived: z.number(),
  withoutRequirements: z.number(),
  sources: z.array(z.object({ id: z.uuid(), kind: z.enum(InstitutionSourceKinds), url: z.string(), label: z.string().nullable() })),
  impact: z.object({ programmes: z.number(), published: z.number(), requirements: z.number(), admissionStats: z.number(), pathways: z.number(), sources: z.number() }),
});
export type InstitutionDetail = z.infer<typeof InstitutionDetail>;

export const getInstitutionDetail = (token: string, id: string) => call(token, `/admin/institutions/${encodeURIComponent(id)}`, InstitutionDetail);

const NecField = z.object({ code: z.string(), name: z.string(), nameMs: z.string().nullable().default(null), fieldId: z.uuid().nullable() });
export type NecField = z.infer<typeof NecField>;
/** What published programmes are missing (see the catalogue service's AdminQueries.dataGaps). */
export const DataGaps = ['no_nec', 'nec_no_careers', 'no_requirement', 'no_duration', 'no_merit'] as const;
export type DataGap = (typeof DataGaps)[number];
/** Gaps an admin cannot fill: ePanduan does not publish an average merit for every programme. */
export const INFO_ONLY_GAPS: readonly DataGap[] = ['no_merit'];
const DataGapsAnswer = z.object({
  items: z.array(
    z.object({
      programmeId: z.uuid(),
      programmeName: z.string(),
      institutionId: z.uuid().nullable(),
      institutionName: z.string().nullable(),
      studyLevel: z.string(),
      necCode: z.string().nullable(),
      necName: z.string().nullable(),
      necNameMs: z.string().nullable().default(null),
      gaps: z.array(z.enum(DataGaps)),
    }),
  ),
  counts: z.record(z.enum(DataGaps), z.number()),
});
export type DataGapsAnswer = z.infer<typeof DataGapsAnswer>;
export const getDataGaps = (token: string) => call(token, '/admin/data-gaps', DataGapsAnswer);

export const listNecFields = (token: string) => call(token, '/admin/nec-fields', z.array(NecField));

/** Institutions with how many programmes each has (all, published, not yet published). */
export const listAdminInstitutions = (token: string) => call(token, '/admin/institutions', z.array(AdminInstitution));

/** Institutions with their website, read fresh (the student pages cache the same list for a few minutes). */
export const listInstitutions = (token: string) =>
  call(token, '/institutions', z.array(z.object({ id: z.uuid(), name: z.string(), shortName: z.string().nullable(), type: z.string(), websiteUrl: z.string().nullable().default(null) })));

/** Stops taking candidates from one entry route. */
/** Stops taking candidates from one entry route, or only from the given candidate categories of it. */
export const removeEntryRoute = (token: string, id: string, entryRoute: string, categories: string[] = []) =>
  call(
    token,
    `/programmes/${encodeURIComponent(id)}/entry-routes/${encodeURIComponent(entryRoute)}${categories.length ? `?categories=${encodeURIComponent(categories.join(','))}` : ''}`,
    z.undefined(),
    { method: 'DELETE' },
  );

/** The average merit an official source published for one intake year. */
export const recordAverageMerit = (token: string, id: string, body: { intakeYear: number; averageMerit: number }) =>
  call(token, `/programmes/${encodeURIComponent(id)}/admission-stats`, z.undefined(), send(body, 'PUT'));

/** The average merit as the admin leaves it in the programme form: the one shown from now on, or none (null). */
export const setAverageMerit = (token: string, id: string, averageMerit: { intakeYear: number; value: number } | null) =>
  call(token, `/programmes/${encodeURIComponent(id)}/average-merit`, z.undefined(), send({ averageMerit }, 'PUT'));

/** An institution's programmes with the values an import compares. */
const InstitutionProgramme = z.object({
  id: z.uuid(),
  programCode: z.string().nullable(),
  name: z.string(),
  studyLevel: StudyLevel,
  durationSemesters: z.number().nullable(),
  necCode: z.string().nullable(),
  studyMode: z.enum(StudyModes).nullable(),
  campuses: z.array(z.string()).default([]),
  hasInterview: z.boolean(),
  isStem: z.boolean(),
  isTvet: z.boolean(),
  bumiputeraOnly: z.boolean(),
  jointDegree: z.boolean().default(false),
  feeder: z.boolean().default(false),
  careers: z.array(z.string()).default([]),
  fees: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  sourceUrl: z.string().nullable(),
  status: StoredStatus,
  pendingStatus: PendingStatus,
  entryRoutes: z.array(z.string()).default([]),
});
export type InstitutionProgramme = z.infer<typeof InstitutionProgramme>;
/** Every requirement version of an institution's programmes, with whether each has Syarat Khas lines. */
const InstitutionRequirement = z.object({
  id: z.uuid(),
  programId: z.uuid(),
  entryRoute: z.string(),
  sourceCategory: z.string().nullable(),
  versionNo: z.number(),
  status: z.string(),
  lines: z.number(),
  hasSpecial: z.boolean(),
  notes: z.number(),
});
export const listInstitutionRequirements = (token: string, id: string) =>
  call(token, `/admin/institutions/${encodeURIComponent(id)}/requirements`, z.array(InstitutionRequirement));

export const listInstitutionProgrammes = (token: string, id: string) =>
  call(token, `/admin/institutions/${encodeURIComponent(id)}/programmes`, z.array(InstitutionProgramme));

/** A candidate category a programme is listed under on ePanduan, with that category's general requirements. */
const FoundCategory = z.object({
  jenprog: z.string(),
  category: z.string(),
  route: z.string().nullable(),
  generalRequirements: z.string().nullable(),
});
export type FoundCategory = z.infer<typeof FoundCategory>;

/** One programme as ePanduan lists it (plain cleaned values from the content service). */
const FoundProgramme = z.object({
  code: z.string(),
  name: z.string(),
  institutionName: z.string().nullable(),
  year: z.number().nullable(),
  merit: z.number().nullable(),
  level: StudyLevel.nullable(),
  levelText: z.string().nullable(),
  studyMode: z.enum(StudyModes).nullable(),
  durationSemesters: z.number().nullable(),
  necCode: z.string().nullable(),
  necName: z.string().nullable(),
  hasInterview: z.boolean().nullable(),
  isStem: z.boolean(),
  isTvet: z.boolean(),
  bumiputeraOnly: z.boolean(),
  feeder: z.boolean(),
  jointDegree: z.boolean().nullable().default(null),
  isNew: z.boolean().default(false),
  note: z.string().nullable(),
  campuses: z.array(z.string()),
  careers: z.string().nullable().default(null),
  fees: z.string().nullable().default(null),
  routes: z.array(z.string()),
  categories: z.array(FoundCategory).default([]),
  sourceUrl: z.string().nullable(),
});
export type FoundProgramme = z.infer<typeof FoundProgramme>;

const EpanduanRun = z.object({
  id: z.uuid(),
  institutionCode: z.string(),
  status: z.enum(['running', 'done', 'failed']),
  pagesRead: z.number(),
  currentCategory: z.string().nullable().default(null),
  found: z.number(),
  error: z.string().nullable(),
  startedAt: z.coerce.date(),
  finishedAt: z.coerce.date().nullable(),
  /** What the newest finished read found (a later failed read does not empty it). */
  programmes: z.array(FoundProgramme),
});
export type EpanduanRun = z.infer<typeof EpanduanRun>;

/** The choices after Form 3, kept up to date from their own official sources: KPM's Kolej Vokasional portal and circulars. */
const AfterForm3Status = z.object({
  kv: z.object({
    session: z.string(),
    collectedAt: z.coerce.date(),
    colleges: z.number(),
    courses: z.number(),
    expectedSession: z.string(),
    /** A newer session is expected (from 1 July) and not read yet. */
    due: z.boolean(),
    last: z.object({ status: z.enum(['running', 'done', 'not_open', 'failed']), pagesRead: z.number(), error: z.string().nullable(), startedAt: z.coerce.date(), finishedAt: z.coerce.date().nullable() }).nullable(),
    changes: z
      .object({ newColleges: z.array(z.string()), goneColleges: z.array(z.string()), newOffers: z.array(z.string()), goneOffers: z.array(z.string()), renamedCourses: z.array(z.string()), changedDescriptions: z.array(z.string()), conditionsChanged: z.boolean() })
      .nullable(),
    conditionsKnown: z.boolean(),
    sources: z.array(z.string()),
  }),
  kpm: z.object({ packages: z.array(z.string()), checkedAt: z.coerce.date(), due: z.boolean(), sources: z.array(z.string()) }),
});
export type AfterForm3Status = z.infer<typeof AfterForm3Status>;
const AfterForm3Report = z.object({
  newProgrammes: z.array(z.string()),
  updatedDrafts: z.array(z.string()),
  proposedChanges: z.array(z.string()),
  leftToAdmin: z.array(z.string()),
  noLongerListed: z.array(z.string()),
  withoutRequirement: z.number(),
});
export type AfterForm3Report = z.infer<typeof AfterForm3Report>;
export type AfterForm3Source = 'kv' | 'kpm';

export const getAfterForm3 = (token: string) => call(token, '/admin/after-form3', AfterForm3Status);
/** Starts reading the Kolej Vokasional portal (a few minutes, in the background). */
export const startKvReading = (token: string) => call(token, '/admin/after-form3/kv/readings', z.object({ id: z.uuid() }), send({}));
export const loadAfterForm3 = (token: string, source: AfterForm3Source) => call(token, `/admin/after-form3/${source}/drafts`, AfterForm3Report, send({}));
export const markPackagesChecked = (token: string) => call(token, '/admin/after-form3/kpm/checks', z.undefined(), send({}));

/** Starts reading one institution's programmes from ePanduan (it takes a minute or two). */
export const startEpanduanRun = (token: string, institutionCode: string) =>
  callService('content', token, '/epanduan/runs', z.object({ id: z.uuid(), status: z.string() }), send({ institutionCode }));
export const latestEpanduanRun = (token: string, institutionCode: string) =>
  callService('content', token, `/epanduan/runs/latest?institutionCode=${encodeURIComponent(institutionCode)}`, z.object({ run: EpanduanRun.nullable() }));

/** Updates already seen on the home page, by institution code (see epanduan-updates). */
export const getSeenUpdates = (token: string) => callService('content', token, '/epanduan/seen', z.record(z.string(), z.array(z.string())));
export const markUpdatesSeen = (token: string, institutionCode: string, keys: string[]) =>
  callService('content', token, '/epanduan/seen', z.undefined(), send({ institutionCode, keys }, 'PUT'));

/** Syarat Khas read from ePanduan for a programme in one category (pending while being read). */
const SpecialRequirement = z.object({
  code: z.string(),
  jenprog: z.string(),
  category: z.string(),
  status: z.enum(['pending', 'done', 'failed']),
  text: z.string().nullable(),
  error: z.string().nullable(),
  readAt: z.coerce.date().nullable(),
});
export type SpecialRequirement = z.infer<typeof SpecialRequirement>;

/** Starts reading Syarat Khas for accepted programmes (every category each one is listed under). */
export const readSpecialRequirements = (token: string, institutionCode: string, codes: string[]) =>
  callService('content', token, '/epanduan/requirements', z.object({ pending: z.number() }), send({ institutionCode, codes }));

/** Codes go in the address, so a large institution is asked for in parts. */
async function inParts<T>(codes: string[], get: (part: string[]) => Promise<T[]>): Promise<T[]> {
  const parts = Array.from({ length: Math.ceil(codes.length / 100) }, (_, i) => codes.slice(i * 100, (i + 1) * 100));
  return (await Promise.all(parts.map(get))).flat();
}
export const listSpecialRequirements = (token: string, codes: string[]) =>
  inParts(codes, (part) => callService('content', token, `/epanduan/requirements?codes=${encodeURIComponent(part.join(','))}`, z.array(SpecialRequirement)));
/** How far a read and the Syarat Khas of some programmes are: a few numbers, asked every few seconds while reading. */
export const ImportProgress = z.object({
  run: z.object({ id: z.string(), status: z.enum(['running', 'done', 'failed']), pagesRead: z.number(), currentCategory: z.string().nullable(), found: z.number() }).nullable(),
  special: z.object({ pending: z.number(), done: z.number(), failed: z.number() }),
});
export type ImportProgress = z.infer<typeof ImportProgress>;
export async function getImportProgress(token: string, institutionCode: string, codes: string[]): Promise<ImportProgress> {
  const ask = (part: string[]) =>
    callService('content', token, `/epanduan/progress?institutionCode=${encodeURIComponent(institutionCode)}&codes=${encodeURIComponent(part.join(','))}`, ImportProgress);
  const parts = Array.from({ length: Math.max(1, Math.ceil(codes.length / 100)) }, (_, i) => codes.slice(i * 100, (i + 1) * 100));
  const all = await Promise.all(parts.map(ask));
  const sum = (k: 'pending' | 'done' | 'failed') => all.reduce((n, x) => n + x.special[k], 0);
  return { run: all[0]!.run, special: { pending: sum('pending'), done: sum('done'), failed: sum('failed') } };
}
/** Programmes as the latest ePanduan read of their institution found them, by programme code. */
export const listFoundProgrammes = (token: string, codes: string[]) =>
  inParts(codes, (part) => callService('content', token, `/epanduan/found?codes=${encodeURIComponent(part.join(','))}`, z.array(FoundProgramme)));

/** The entry routes a programme takes candidates from, with the ePanduan category each came from. */
export const setEntryRoutes = (token: string, id: string, routes: Array<{ entryRoute: string; sourceCategory: string | null }>) =>
  call(token, `/programmes/${encodeURIComponent(id)}/entry-routes`, z.undefined(), send({ routes }, 'PUT'));

const CareerDraft = z.object({
  occupationCode: z.string(),
  title: z.string(),
  titleEn: z.string().nullable(),
  unitTitle: z.string(),
  score: z.number(),
  status: z.enum(['pending', 'approved', 'rejected']),
  decidedAt: z.coerce.date().nullable(),
});
const CareerDraftsAnswer = z.object({
  /** When the weekly search last finished. */
  checkedAt: z.coerce.date().nullable(),
  fields: z.array(
    z.object({
      necCode: z.string(),
      necName: z.string().nullable(),
      necNameMs: z.string().nullable().default(null),
      isGap: z.boolean(),
      programmes: z.array(z.object({ id: z.uuid(), name: z.string() })),
      drafts: z.array(CareerDraft),
    }),
  ),
});
export type CareerDraftsAnswer = z.infer<typeof CareerDraftsAnswer>;

/** NEC fields eMASCO links no careers to, with the careers the text model proposed and what admins decided. */
export const getCareerDrafts = (token: string) => call(token, '/admin/career-drafts', CareerDraftsAnswer);
/** Runs the weekly search now, for every field nobody has decided yet. */
export const prepareCareerDrafts = (token: string) => call(token, '/admin/career-drafts/prepare', z.object({ fields: z.number(), proposed: z.number() }), { method: 'POST' });
/** The careers students see for a field; none keeps the nearest field's. */
export const chooseCareers = (token: string, nec: string, chosen: string[]) => call(token, `/admin/career-drafts/${nec}`, z.object({ chosen: z.number() }), send({ chosen }, 'PUT'));

const ProgrammeText = z.object({
  /** Null for a moment after a change, until the service gives the text its row. */
  id: z.uuid().nullable(),
  part: z.enum(['name', 'career', 'fees', 'note', 'sentence', 'heading']),
  /** The first entry route that uses it; null for its details. */
  route: z.string().nullable(),
  /** The official text; the translation is in the other language. */
  source: z.string(),
  sourceLanguage: z.enum(['ms', 'en']),
  translated: z.string().nullable(),
  method: z.enum(['rules', 'ai', 'admin']).nullable(),
  status: z.enum(['missing', 'pending', 'approved', 'rejected']),
  /** No wording in the other language yet, and no admin chose to keep the official text. */
  waiting: z.boolean(),
  /** How many programmes use the same text: one correction changes it for all of them. */
  usedBy: z.number(),
});
export type ProgrammeText = z.infer<typeof ProgrammeText>;
export type TranslationDecision = { action: 'approve' | 'reject' | 'reset' } | { action: 'edit'; translated: string };

/** A programme's name, careers, fees, note and requirement sentences with their other language. */
export const getProgrammeTexts = (token: string, programmeId: string) => call(token, `/admin/programmes/${programmeId}/translations`, z.array(ProgrammeText));
export const decideTranslation = (token: string, id: string, decision: TranslationDecision) => call(token, `/admin/translations/${id}`, z.object({ ok: z.boolean() }), send(decision, 'PUT'));

export type TextKind = 'programme_name' | 'requirement' | 'career' | 'detail';
/** A suggestion for the other language of one text a form holds (either way); nothing is stored. Null when it could not be read safely. */
export const suggestTranslation = (token: string, body: { kind: TextKind; text: string; from: 'ms' | 'en' }) =>
  call(token, '/admin/translations/suggest', z.object({ from: z.enum(['ms', 'en']), translated: z.string().nullable() }), send(body));
/** The other language of a form's texts, as the admin wrote or checked it. */
export type KeptTranslation = { kind: TextKind; source: string; sourceLanguage: 'ms' | 'en'; translated: string };
export const keepTranslations = (token: string, items: KeptTranslation[]) => call(token, '/admin/translations', z.object({ kept: z.number() }), send({ items }, 'PUT'));

const ProspectusRun = z.object({
  id: z.uuid(),
  fileName: z.string(),
  sourceUrl: z.string().nullable(),
  status: z.enum(['running', 'done', 'failed']),
  pages: z.number(),
  pagesRead: z.number(),
  found: z.number(),
  error: z.string().nullable(),
  startedAt: z.coerce.date(),
  finishedAt: z.coerce.date().nullable(),
  programmes: z.array(
    z.object({
      name: z.string(),
      level: z.enum(['degree', 'foundation', 'diploma', 'certificate']),
      durationSemesters: z.number().nullable(),
      page: z.number(),
      quote: z.string(),
    }),
  ),
});
export type ProspectusRun = z.infer<typeof ProspectusRun>;

/** The newest prospectus reading of an institution, with the programmes it found (each with its quote and page). */
export const latestProspectusRun = (token: string, institutionId: string) =>
  callService('content', token, `/prospectus/runs/latest?institutionId=${encodeURIComponent(institutionId)}`, z.object({ run: ProspectusRun.nullable() })).then((r) => r.run);

/** Starts reading a prospectus PDF in the background. */
export const startProspectusRun = (token: string, body: { institutionId: string; fileName: string; sourceUrl: string | null; data: string }) =>
  callService('content', token, '/prospectus/runs', z.object({ id: z.uuid(), pages: z.number() }), send(body));
