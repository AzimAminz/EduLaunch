import { z } from 'zod';

/** The roadmap as the recommendation service answers it (modules/roadmap/domain there says what each part means). */
export const Qualifications = [
  'lower_secondary', 'upper_secondary', 'vocational_college', 'spm', 'igcse', 'o_level', 'svm', 'skm', 'certificate',
  'foundation', 'matriculation', 'stpm', 'a_level', 'ib', 'stam', 'diploma', 'dvm', 'dkm', 'degree',
] as const;
export type Qualification = (typeof Qualifications)[number];
/** Qualifications without verified requirements: a student can look at their path, marked "to be confirmed". */
export const OtherQualifications = ['igcse', 'o_level', 'ib', 'stam'] as const;
export type OtherQualification = (typeof OtherQualifications)[number];

const Standing = z.enum(['eligible', 'almost', 'not_yet', 'verify', 'later', 'no_results']);
export type Standing = z.infer<typeof Standing>;
const Level = z.enum(['high', 'medium', 'low']);

const Rule = z.object({
  type: z.enum(['min_grade', 'key_subject', 'min_credits', 'min_cgpa', 'min_muet', 'subjects_from_list', 'related_field']),
  subjectId: z.string().nullable(),
  required: z.union([z.string(), z.number()]).nullable(),
  actual: z.union([z.string(), z.number()]).nullable(),
  passed: z.boolean(),
  minGrade: z.string().nullable().optional(),
  subjectIds: z.array(z.string()).optional(),
  unknown: z.boolean().optional(),
});
const Group = z.object({ passed: z.boolean(), rules: z.array(Rule) });
export type Group = z.infer<typeof Group>;
const Reach = z.object({ total: z.number(), eligible: z.number(), almost: z.number(), closest: z.array(Group) });
const Range = z.object({ lowest: z.number(), demanding: z.number() }).nullable();

const Step = z.object({
  qualification: z.enum(Qualifications),
  standing: Standing,
  reach: Reach.nullable(),
  conditions: z.object({ programmes: z.number(), cgpa: Range, muet: Range, streams: z.array(z.object({ stream: z.string(), count: z.number() })), generalOnly: z.boolean() }).nullable(),
  work: z.boolean(),
});
export type Step = z.infer<typeof Step>;

const Route = z.object({ key: z.enum(Qualifications), steps: z.array(Step).min(1), standing: Standing, spm: Reach.nullable(), narrow: z.boolean() });
export type Route = z.infer<typeof Route>;

const Reason = z.discriminatedUnion('code', [
  z.object({ code: z.literal('interest'), level: Level, types: z.array(z.enum(['R', 'I', 'A', 'S', 'E', 'C'])) }),
  z.object({ code: z.literal('strengths'), subjects: z.array(z.object({ subjectId: z.string(), grade: z.string() })) }),
  z.object({ code: z.literal('continues'), level: Level, name: z.string() }),
  z.object({ code: z.literal('standing'), standing: Standing }),
  z.object({ code: z.literal('improve'), subjects: z.array(z.string()) }),
]);
export type Reason = z.infer<typeof Reason>;

const Targets = z.object({
  mode: z.enum(['school', 'spm', 'fixed', 'degree']),
  goal: z.enum(['degree', 'diploma']),
  subjects: z.array(
    z.object({
      subjectId: z.string(),
      current: z.string().nullable(),
      required: z.string(),
      suggested: z.string(),
      steps: z.number().nullable(),
      priority: z.enum(['high', 'medium', 'low', 'done']),
      share: z.number().nullable(),
      blocks: z.boolean(),
    }),
  ),
  numbers: z.array(z.object({ kind: z.enum(['cgpa', 'muet']), current: z.number().nullable(), required: z.number(), suggested: z.number() })),
  opens: z.object({ total: z.number(), now: z.number(), required: z.number(), suggested: z.number() }),
});
export type Targets = z.infer<typeof Targets>;

const Stream = z.object({
  programId: z.string(),
  name: z.string(),
  kind: z.enum(['school', 'college']),
  standing: z.enum(['eligible', 'almost', 'not_yet']).nullable(),
  opens: z.object({ open: z.number(), total: z.number() }).nullable(),
});
export type Stream = z.infer<typeof Stream>;

const Kind = z.object({ name: z.string(), source: z.string(), standing: z.enum(['eligible', 'almost', 'not_yet']).nullable(), from: z.string().nullable() });
const Skills = z.object({ qualification: z.enum(['skm', 'dkm']), name: z.string(), levels: z.array(z.number()).min(1), centres: z.number(), from: z.string().nullable() });

export const Roadmap = z.object({
  stage: z.enum(Qualifications),
  unverified: z.boolean(),
  isTargetBased: z.boolean(),
  missing: z.array(z.enum(['results', 'spm', 'interest', 'cgpa', 'muet', 'study'])),
  picks: z.array(z.object({ kind: z.enum(['best', 'alternative', 'aspirational']), field: z.string(), reasons: z.array(Reason) })),
  fields: z.array(z.object({ key: z.string(), group: z.string(), interest: Level.nullable(), standing: Standing, route: z.enum(Qualifications).nullable() })),
  selected: z.object({ key: z.string(), routes: z.array(Route), targets: Targets.nullable(), streams: z.array(Stream), foundations: z.array(Kind), diplomas: z.array(Kind), certificates: z.array(Kind), degrees: z.array(Kind), skills: z.array(Skills), colleges: z.array(z.object({ programId: z.string(), name: z.string(), from: z.string().nullable() })), necCodes: z.array(z.string()) }).nullable(),
});
export type Roadmap = z.infer<typeof Roadmap>;
