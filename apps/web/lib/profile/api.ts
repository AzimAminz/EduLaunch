import 'server-only';
import { HigherQualifications, RecordQualifications, StudentSnapshot, type HigherQualification } from '@edulaunch/contracts';
import { z } from 'zod';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://127.0.0.1:4000';

export const EducationLevel = StudentSnapshot.shape.educationLevel;
export type EducationLevel = z.infer<typeof EducationLevel>;

const Me = z.object({
  studentId: z.uuid(),
  educationLevel: EducationLevel.nullable(),
  formYear: z.number().nullable(),
  higherQualification: z.enum(HigherQualifications).nullable().default(null),
});
export type Me = z.infer<typeof Me>;

/** Calls the profile service through the gateway as the signed-in student. */
async function call<T extends z.ZodType>(token: string, path: string, schema: T, init: RequestInit = {}): Promise<z.infer<T>> {
  const res = await fetch(`${GATEWAY_URL}/api/profile${path}`, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    const code = await res
      .json()
      .then((b: { code?: unknown }) => (typeof b.code === 'string' ? b.code : undefined))
      .catch(() => undefined);
    throw new ProfileRequestError(res.status, code, path);
  }
  return schema.parse(await res.json());
}

/** A refused profile request, with the service's error code (e.g. record_year_taken) when it sent one. */
export class ProfileRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    path: string,
  ) {
    super(`Profile request failed (${status}${code ? `, ${code}` : ''}) for ${path}`);
  }
}

/** Creates the profile on first use. */
export const getMe = (token: string) => call(token, '/me', Me);

export interface LevelBody {
  level: EducationLevel;
  formYear: number | null;
  higherQualification: HigherQualification | null;
}

/** Sets the level; records that no longer fit it are removed by the profile service (see previewLevelChange). */
export const setEducationLevel = (token: string, body: LevelBody) => call(token, '/me/education-level', Me, { method: 'PATCH', body: JSON.stringify(body) });

const RecordSummary = z.object({ id: z.uuid(), qualification: z.enum(RecordQualifications), kind: z.enum(['actual', 'target', 'school']), examYear: z.number().nullable(), formLevel: z.number().nullable().default(null) });
export type RecordSummary = z.infer<typeof RecordSummary>;

/** The saved records a level change would remove, shown to the student before they confirm. */
export const previewLevelChange = (token: string, body: LevelBody) =>
  call(token, '/me/education-level/preview', z.object({ remove: z.array(RecordSummary) }), { method: 'POST', body: JSON.stringify(body) });

export const Qualification = z.enum(RecordQualifications);
export const RecordKind = z.enum(['actual', 'target', 'school']);
export type Qualification = z.infer<typeof Qualification>;
export type RecordKind = z.infer<typeof RecordKind>;

const AcademicRecord = z.object({
  id: z.uuid(),
  qualification: Qualification,
  kind: RecordKind,
  examYear: z.number().nullable(),
  formLevel: z.number().nullable().default(null),
  cgpa: z.number().nullable(),
  muetBand: z.number().nullable(),
  fieldId: z.uuid().nullable(),
  customFieldName: z.string().nullable().default(null),
  necCode: z.string().nullable().default(null),
  semesterGpas: z.array(z.number().nullable()).nullable().default(null),
  programmeName: z.string().nullable(),
  qualificationLevel: z.number().nullable().default(null),
  stream: z.string().nullable().default(null),
  subjects: z.array(z.object({ subjectId: z.uuid(), grade: z.string(), customName: z.string().nullable() })),
  status: z.enum(['draft', 'confirmed']),
});
export type AcademicRecord = z.infer<typeof AcademicRecord>;

/** The student's record of one kind (school grades, SPM targets or actual SPM), or null before the first save. */
export async function getCurrentRecord(token: string, qualification: Qualification, kind: RecordKind, examYear: number | null = null) {
  const year = examYear ? `&examYear=${examYear}` : '';
  const { record } = await call(token, `/me/records/current?qualification=${qualification}&kind=${kind}${year}`, z.object({ record: AcademicRecord.nullable() }));
  return record;
}

export interface SaveRecordBody {
  qualification: Qualification;
  kind: RecordKind;
  examYear: number | null;
  formLevel?: number | null;
  subjects: Array<{ subjectId: string; grade: string; customName: string | null }>;
  cgpa?: number | null;
  muetBand?: number | null;
  fieldId?: string | null;
  programmeName?: string | null;
  qualificationLevel?: number | null;
  stream?: string | null;
  customFieldName?: string | null;
  necCode?: string | null;
  semesterGpas?: Array<number | null> | null;
}

export const saveCurrentRecord = (token: string, body: SaveRecordBody) => call(token, '/me/records/current', AcademicRecord, { method: 'PUT', body: JSON.stringify(body) });

/** Saves the whole form onto one older record, its year and form included. */
export const saveRecordById = (token: string, id: string, body: Omit<SaveRecordBody, 'qualification' | 'kind'>) =>
  call(token, `/me/records/${encodeURIComponent(id)}`, AcademicRecord, { method: 'PUT', body: JSON.stringify(body) });

/** Every saved record: the student's academic history across levels, newest exam year first. */
export const listRecords = (token: string) => call(token, '/me/records', z.array(AcademicRecord));

export const getRecord = (token: string, id: string) => call(token, `/me/records/${encodeURIComponent(id)}`, AcademicRecord);

const Details = z.object({
  schoolName: z.string().nullable(),
  dateOfBirth: z.string().nullable(),
  parentConsentAt: z.coerce.date().nullable(),
});
export type Details = z.infer<typeof Details>;

/** The student's personal details (school, date of birth) and when a parent agreed, if they have. */
export const getDetails = (token: string) => call(token, '/me/details', Details);

export const updateDetails = (token: string, body: { schoolName?: string | null; dateOfBirth?: string | null }) =>
  call(token, '/me/details', Details, { method: 'PATCH', body: JSON.stringify(body) });

const NotificationPrefs = z.object({ requirementChanges: z.boolean(), resultReleases: z.boolean().default(true) });
export type NotificationPrefs = z.infer<typeof NotificationPrefs>;

export const getNotificationPrefs = (token: string) => call(token, '/me/notifications', NotificationPrefs);
export const setNotificationPrefs = (token: string, body: z.input<typeof NotificationPrefs>) => call(token, '/me/notifications', NotificationPrefs, { method: 'PATCH', body: JSON.stringify(body) });

/** Records that a parent or guardian agreed (students under 18). */
export const giveParentConsent = (token: string) => call(token, '/me/parent-consent', Details, { method: 'POST' });

/** The programmes the student saved (Pilihan disimpan, the home page, "download my data"). */
export const listSavedProgrammes = (token: string) => call(token, '/me/saved-programmes', z.array(z.object({ programId: z.uuid(), savedAt: z.coerce.date().optional() }).loose()));
export const saveProgramme = (token: string, programId: string) => call(token, `/me/saved-programmes/${encodeURIComponent(programId)}`, z.object({ saved: z.boolean() }), { method: 'PUT' });
export const unsaveProgramme = (token: string, programId: string) => call(token, `/me/saved-programmes/${encodeURIComponent(programId)}`, z.object({ saved: z.boolean() }), { method: 'DELETE' });

/** Deletes the student's account everywhere (the profile service also deletes the sign-in account). */
export async function deleteMyAccount(token: string): Promise<void> {
  const res = await fetch(`${GATEWAY_URL}/api/profile/me`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) throw new Error(`Account deletion failed (${res.status})`);
}

/** The student's study and career plan ("Roadmap saya"): route, programme, career, in order. */
const RoadmapStep = z.object({ type: z.enum(['route', 'programme', 'career', 'note']), programId: z.uuid().nullable().default(null), label: z.string() });
export type RoadmapStep = z.infer<typeof RoadmapStep>;
export const getRoadmap = (token: string) => call(token, '/me/roadmap', z.object({ steps: z.array(RoadmapStep) }));
export const saveRoadmap = (token: string, steps: Array<{ type: 'route' | 'career' | 'note'; label: string } | { type: 'programme'; programId: string; label: string }>) =>
  call(token, '/me/roadmap', z.object({ steps: z.array(z.unknown()) }), { method: 'PUT', body: JSON.stringify({ steps }) });

const ActivityAttempt = z.object({
  activityId: z.uuid(),
  enjoymentRating: z.number().int().min(1).max(5).nullable(),
  reflection: z.string().nullable(),
  completedAt: z.coerce.date().nullable(),
});
export type ActivityAttempt = z.infer<typeof ActivityAttempt>;

/** The exploration activities the student finished. */
export const listActivityAttempts = (token: string) => call(token, '/me/activities', z.array(ActivityAttempt));

/** Saves a finished activity: how much the student enjoyed it (1 to 5) and an optional note. */
export const finishActivity = (token: string, activityId: string, body: { enjoymentRating: number; reflection: string | null }) =>
  call(token, `/me/activities/${activityId}`, ActivityAttempt, { method: 'PUT', body: JSON.stringify(body) });
