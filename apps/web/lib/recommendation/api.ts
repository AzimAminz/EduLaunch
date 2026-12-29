import 'server-only';
import { z } from 'zod';
import { getTranslator } from '../catalogue/api';
import type { Locale } from '../i18n/locale';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://127.0.0.1:4000';

const RuleDetail = z.object({
  type: z.enum(['min_grade', 'key_subject', 'min_credits', 'min_cgpa', 'min_muet', 'subjects_from_list', 'related_field']),
  subjectId: z.string().nullable(),
  required: z.union([z.string(), z.number()]).nullable(),
  actual: z.union([z.string(), z.number()]).nullable(),
  passed: z.boolean(),
  minGrade: z.string().nullable().optional(),
  subjectIds: z.array(z.string()).optional(),
  necCodes: z.array(z.string()).optional(),
  /** The line could not be decided from what the student entered; it is listed to confirm. */
  unknown: z.boolean().optional(),
});
export type RuleDetail = z.infer<typeof RuleDetail>;

const Group = z.object({ passed: z.boolean(), rules: z.array(RuleDetail) });
export type EligibilityGroup = z.infer<typeof Group>;

export const EligibilityAnswer = z.discriminatedUnion('state', [
  z.object({ state: z.literal('no_requirement') }),
  z.object({ state: z.literal('no_route'), routes: z.array(z.string()), askUniversity: z.boolean().default(false) }),
  z.object({ state: z.literal('no_results'), entryRoute: z.string(), missing: z.enum(['grades', 'cgpa']).default('grades') }),
  z.object({
    state: z.literal('checked'),
    entryRoute: z.string(),
    status: z.enum(['eligible', 'almost', 'not_yet']),
    isTargetBased: z.boolean(),
    /** Only Syarat Am is published for this route (see standingOf). */
    generalOnly: z.boolean().default(false),
    groups: z.array(Group),
    /** Conditions the student confirms or the university checks (interview, citizenship, health). */
    toConfirm: z.array(z.string()).default([]),
    /** The fewest grade raises that would get the student in (checked by the service); null when none would. */
    improve: z.array(z.object({ subjectId: z.string(), from: z.string(), to: z.string() })).nullable().default(null),
    /** The student's own grades, for trying others. */
    grades: z.array(z.object({ subjectId: z.string(), grade: z.string(), scale: z.string() })).default([]),
  }),
]);
export type EligibilityAnswer = z.infer<typeof EligibilityAnswer>;

/** "Can I enter this programme?" for the signed-in student (recommendation service, through the gateway). */
export async function getEligibility(token: string, programId: string): Promise<EligibilityAnswer> {
  const res = await fetch(`${GATEWAY_URL}/api/recommendation/me/eligibility/${encodeURIComponent(programId)}`, {
    headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Eligibility request failed (${res.status})`);
  return EligibilityAnswer.parse(await res.json());
}

/** The same check with some grades changed; nothing is saved. */
export async function getWhatIf(token: string, programId: string, grades: Array<{ subjectId: string; grade: string }>): Promise<EligibilityAnswer> {
  const res = await fetch(`${GATEWAY_URL}/api/recommendation/me/eligibility/${encodeURIComponent(programId)}/what-if`, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ grades }),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`What-if request failed (${res.status})`);
  return EligibilityAnswer.parse(await res.json());
}

const PathwayOption = z.object({
  programId: z.string(),
  name: z.string(),
  institutionId: z.string().nullable(),
  studyLevel: z.string(),
  necCode: z.string().nullable(),
  status: z.enum(['eligible', 'almost']),
  sameInstitution: z.boolean(),
  generalOnly: z.boolean().default(false),
});
export type PathwayOption = z.infer<typeof PathwayOption>;

export const PathwaysAnswer = z.discriminatedUnion('state', [
  z.object({ state: z.literal('unavailable') }),
  z.object({ state: z.literal('no_results') }),
  z.object({ state: z.literal('eligible') }),
  z.object({
    state: z.literal('found'),
    /** Another route the programme takes (a diploma first…), with the programmes of that route the student can enter. */
    steps: z.array(z.object({ route: z.string(), options: z.array(PathwayOption) })),
    /** Programmes at the same level in a related field that the student can enter. */
    similar: z.array(PathwayOption),
  }),
]);
export type PathwaysAnswer = z.infer<typeof PathwaysAnswer>;

/** Other ways into a programme the student cannot enter yet (recommendation service, through the gateway). */
export async function getPathways(token: string, programId: string, locale: Locale = 'ms'): Promise<PathwaysAnswer> {
  const res = await fetch(`${GATEWAY_URL}/api/recommendation/me/pathways/${encodeURIComponent(programId)}`, {
    headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Pathways request failed (${res.status})`);
  const answer = PathwaysAnswer.parse(await res.json());
  if (answer.state !== 'found') return answer;
  const tr = await getTranslator(locale);
  const named = (options: PathwayOption[]) => options.map((o) => ({ ...o, name: tr(o.name) }));
  return { ...answer, steps: answer.steps.map((s) => ({ ...s, options: named(s.options) })), similar: named(answer.similar) };
}

const RiasecType = z.enum(['R', 'I', 'A', 'S', 'E', 'C']);

export const Recommendation = z.object({
  programId: z.uuid(),
  programName: z.string(),
  eligibility: z.enum(['eligible', 'almost', 'not_yet']),
  score: z.number(),
  isTopMatch: z.boolean(),
  isTargetBased: z.boolean(),
  details: z.object({
    institutionId: z.uuid().nullable(),
    studyLevel: z.string(),
    durationSemesters: z.number().int().nullable(),
    entryRoute: z.string(),
    generalOnly: z.boolean().default(false),
    entryRoutes: z.array(z.string()),
    averageMerit: z.object({ intakeYear: z.number().int(), value: z.number() }).nullable(),
    interest: z.object({ fit: z.number(), level: z.enum(['high', 'medium', 'low']), sharedTypes: z.array(RiasecType), fieldId: z.uuid().nullable(), specialisation: z.string().nullable().default(null) }).nullable(),
    continuity: z
      .object({ score: z.number(), level: z.enum(['high', 'medium', 'low']), fieldMatch: z.enum(['same', 'related', 'none']).nullable(), textSimilarity: z.number().nullable(), qualification: z.string(), name: z.string().nullable() })
      .nullable()
      .default(null),
    /** Where it is offered (for a Kolej Vokasional course, every college that teaches it). */
    campuses: z.array(z.string()).default([]),
    met: z.array(RuleDetail),
    unmet: z.array(z.array(RuleDetail)),
    toConfirm: z.array(z.string()),
  }),
});
export type Recommendation = z.infer<typeof Recommendation>;

const Recommendations = z.object({
  items: z.array(Recommendation),
  generatedAt: z.coerce.date().nullable(),
  /** Fewer than five programmes the student can enter: point them to other ways in. */
  needsAlternativePathways: z.boolean().default(false),
});
export type Recommendations = z.infer<typeof Recommendations>;

async function recommendations(token: string, path: '' | '/refresh', method: 'GET' | 'POST'): Promise<Recommendations> {
  const res = await fetch(`${GATEWAY_URL}/api/recommendation/me/recommendations${path}`, {
    method,
    headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Recommendations request failed (${res.status})`);
  return Recommendations.parse(await res.json());
}

/** The student's ranked programmes (worked out the first time they are asked for). */
export async function getRecommendations(token: string, locale: Locale = 'ms'): Promise<Recommendations> {
  const [list, tr] = await Promise.all([recommendations(token, '', 'GET'), getTranslator(locale)]);
  return { ...list, items: list.items.map((i) => ({ ...i, programName: tr(i.programName) })) };
}

/** Works the list out again now. */
export async function refreshRecommendations(token: string): Promise<Recommendations> {
  return recommendations(token, '/refresh', 'POST');
}
