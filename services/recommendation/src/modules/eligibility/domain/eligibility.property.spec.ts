import { GradeScales, type PublishedRequirement, type RequirementRuleDto, type StudentSnapshot } from '@edulaunch/contracts';
import * as fc from 'fast-check';
import { EligibilityEngine } from './eligibility-engine.js';

/**
 * Random results against random requirements, judged by a second, deliberately plain reading of the rules written here
 * from the wording of the conditions, not from the engine.
 */
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SUBJECTS = [1, 2, 3, 4, 5, 6].map(uuid);
const SCALES = ['spm', 'stpm', 'a_level', 'school'] as const;
type Scale = (typeof SCALES)[number];

const line = (more: Partial<RequirementRuleDto>): Omit<RequirementRuleDto, 'id' | 'orGroup' | 'position'> => ({
  conditionType: 'min_grade', subjectId: null, minGrade: null, minValue: null, officialText: 'x', part: 'special', section: null, subjectIds: [], minCount: null, necCodes: [], ...more,
});
const ruleFor = (scale: Scale) =>
  fc.oneof(
    fc.record({ subjectId: fc.constantFrom(...SUBJECTS), minGrade: fc.constantFrom(...GradeScales[scale]) }).map((x) => line(x)),
    fc.record({ minValue: fc.integer({ min: 1, max: 6 }), minGrade: fc.constantFrom(...GradeScales[scale]) }).map((x) => line({ conditionType: 'min_credits', ...x })),
    fc.integer({ min: 0, max: 40 }).map((x) => line({ conditionType: 'min_cgpa', minValue: x / 10 })),
    fc.constantFrom(1, 2, 2.5, 3, 4, 5.5).map((minValue) => line({ conditionType: 'min_muet', minValue })),
  );
const cases = fc.constantFrom(...SCALES).chain((scale) =>
  fc.record({
    scale: fc.constant(scale),
    groups: fc.array(fc.array(ruleFor(scale), { minLength: 1, maxLength: 3 }), { minLength: 1, maxLength: 5 }),
    grades: fc.uniqueArray(fc.record({ subjectId: fc.constantFrom(...SUBJECTS), grade: fc.constantFrom(...GradeScales[scale]) }), { selector: (g) => g.subjectId, maxLength: 6 }),
    cgpa: fc.option(fc.integer({ min: 0, max: 40 }).map((x) => x / 10)),
    muetBand: fc.option(fc.constantFrom(1, 2, 2.5, 3, 4, 5.5)),
  }),
);
type Case = typeof cases extends fc.Arbitrary<infer T> ? T : never;

const requirement = (c: Case): PublishedRequirement => ({
  requirementId: uuid(90), programId: uuid(91), entryRoute: 'spm', versionNo: 1, sourceCategory: null,
  rules: c.groups.flatMap((g, i) => g.map((r, position) => ({ ...r, id: uuid(100 + i * 10 + position), orGroup: i + 1, position }))),
});
/** As the profile service sends it: the main scale is the SPM one, or the school one before SPM; every grade carries its own. */
const mainScale = (c: Case) => (c.scale === 'school' ? 'school' : 'spm');
const student = (c: Case): StudentSnapshot => ({
  studentId: uuid(92), educationLevel: 'after_spm', isTargetBased: false, gradeScale: mainScale(c), grades: c.grades.map((g) => ({ ...g, scale: c.scale })), cgpa: c.cgpa, muetBand: c.muetBand, riasec: null,
}) as StudentSnapshot;
const run = (c: Case) => new EligibilityEngine().check(requirement(c), { snapshot: student(c), subjectNames: new Map() });

/** Plain reading: every group needs one line that is met; something not entered never meets a line. */
function meets(c: Case): boolean {
  const order = GradeScales[c.scale] as readonly string[];
  const atLeast = (grade: string, min: string) => order.indexOf(grade) <= order.indexOf(min);
  return c.groups.every((g) =>
    g.some((r) => {
      switch (r.conditionType) {
        case 'min_grade': return c.grades.some((x) => x.subjectId === r.subjectId && atLeast(x.grade, r.minGrade!));
        // With no level named, credits are SPM (or school) credits.
        case 'min_credits': return (c.scale === mainScale(c) ? c.grades : []).filter((x) => atLeast(x.grade, r.minGrade!)).length >= r.minValue!;
        case 'min_cgpa': return c.cgpa !== null && c.cgpa >= r.minValue!;
        default: return c.muetBand !== null && c.muetBand >= r.minValue!;
      }
    }),
  );
}

it('checks a subject the student did not take on its own exam scale (B- is an STPM grade, not an SPM one)', () => {
  const c = { scale: 'stpm', groups: [[line({ subjectId: SUBJECTS[0]!, minGrade: 'B-' })]], grades: [], cgpa: 3, muetBand: 4 } as unknown as Case;
  const result = run(c);
  expect(result.status).toBe('not_yet');
  expect(result.groups[0]!.rules[0]).toMatchObject({ required: 'B-', actual: null, passed: false });
});

it('counts a CGPA or MUET shortfall in tenths: 0.1 short is almost, half a band or more is not', () => {
  const at = (more: Partial<RequirementRuleDto>, cgpa: number, muetBand: number) => run({ scale: 'stpm', groups: [[line(more)]], grades: [], cgpa, muetBand } as unknown as Case).status;
  expect(at({ conditionType: 'min_cgpa', minValue: 3 }, 2.9, 4)).toBe('almost');
  expect(at({ conditionType: 'min_cgpa', minValue: 3 }, 2.8, 4)).toBe('not_yet');
  expect(at({ conditionType: 'min_muet', minValue: 3 }, 3, 2.5)).toBe('not_yet');
});

// Thousands of cases each: a busy computer can need more than the usual five seconds.
describe('eligibility, on random students and requirements', { timeout: 30_000 }, () => {
  it('is eligible exactly when every condition group is met', async () => {
    await fc.assert(fc.property(cases, (c) => { expect(run(c).status === 'eligible').toBe(meets(c)); }), { numRuns: 3000 });
  });

  it('names what is missing whenever the student is not eligible, and nothing when they are', async () => {
    await fc.assert(fc.property(cases, (c) => { const r = run(c); expect(r.missing.length > 0).toBe(r.status !== 'eligible'); }), { numRuns: 1500 });
  });

  it('never gets worse when one grade gets better', async () => {
    const rank = { not_yet: 0, almost: 1, eligible: 2 };
    await fc.assert(
      fc.property(cases, fc.nat(5), (c, n) => {
        const g = c.grades[n];
        const scale = GradeScales[c.scale] as readonly string[];
        if (!g || scale.indexOf(g.grade) === 0) return;
        const better = { ...c, grades: c.grades.map((x) => (x === g ? { ...x, grade: scale[scale.indexOf(x.grade) - 1]! } : x)) } as Case;
        expect(rank[run(better).status]).toBeGreaterThanOrEqual(rank[run(c).status]);
      }),
      { numRuns: 3000 },
    );
  });
});
