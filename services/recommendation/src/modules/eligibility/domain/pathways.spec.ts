import type { ProgramSummary, PublishedRequirement, RequirementRuleDto, StudentSnapshot } from '@edulaunch/contracts';
import { describe, expect, it } from 'vitest';
import { closeness, findPathways } from './pathways.js';

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const UTEM = id(90);
const OTHER = id(91);
const ICT = id(80);
const math = id(70);

const programme = (n: number, over: Partial<ProgramSummary>): ProgramSummary => ({
  id: id(n),
  institutionId: UTEM,
  name: `Programme ${n}`,
  studyLevel: 'diploma',
  durationSemesters: 6,
  fieldIds: [ICT],
  necCode: '0613',
  entryRoutes: ['spm'],
  campuses: [],
  averageMerit: null,
  ...over,
});

// A requirement for the SPM route: Mathematics at least `grade`.
const spmMaths = (programId: string, grade: string): PublishedRequirement => ({
  requirementId: `${programId.slice(0, -2)}aa`,
  programId,
  entryRoute: 'spm',
  versionNo: 1,
  sourceCategory: null,
  rules: [{ id: id(60), orGroup: 1, conditionType: 'min_grade', subjectId: math, minGrade: grade, minValue: null, officialText: 'Gred', part: 'special', section: null, subjectIds: [], minCount: null, necCodes: [], position: 0 } satisfies RequirementRuleDto],
});

const spmLeaver = (mathsGrade: string): StudentSnapshot => ({
  studentId: id(99),
  educationLevel: 'after_spm',
  isTargetBased: false,
  gradeScale: 'spm',
  grades: [{ subjectId: math, grade: mathsGrade }],
  cgpa: null,
  muetBand: null,
  riasec: null,
});

const degree = programme(1, { name: 'Ijazah Sains Komputer', studyLevel: 'degree', entryRoutes: ['stpm', 'matrikulasi', 'diploma'] });

describe('closeness of fields', () => {
  it('ranks the same NEC field, then narrow, broad, and a shared catalogue field', () => {
    expect(closeness(degree, programme(2, { necCode: '0613' }))).toBe(0);
    expect(closeness(degree, programme(2, { necCode: '0612' }))).toBe(1);
    expect(closeness(degree, programme(2, { necCode: '0688' }))).toBe(2);
    expect(closeness(degree, programme(2, { necCode: '0411' }))).toBe(3);
    expect(closeness(degree, programme(2, { necCode: '0411', fieldIds: [] }))).toBeNull();
  });
});

describe('alternative pathways', () => {
  it('offers diplomas in a related field that an SPM leaver can enter, as a step to a degree', () => {
    const near = programme(2, { name: 'Diploma Sains Komputer', necCode: '0613' });
    const far = programme(3, { name: 'Diploma Perakaunan', necCode: '0411', fieldIds: [] });
    const hard = programme(4, { name: 'Diploma Kejuruteraan Perisian', necCode: '0612' });
    const r = findPathways({
      target: degree,
      candidates: [near, far, hard],
      requirements: [spmMaths(near.id, 'C'), spmMaths(far.id, 'C'), spmMaths(hard.id, 'A')],
      snapshot: spmLeaver('B'),
      ctx: { snapshot: spmLeaver('B'), subjectNames: new Map() },
      targetEligible: false,
    });
    expect(r.steps.map((s) => s.route)).toEqual(['stpm', 'diploma']);
    expect(r.steps[0]!.options).toEqual([]); // STPM is Form 6 at school
    expect(r.steps[1]!.options.map((o) => o.name)).toEqual(['Diploma Sains Komputer']);
  });

  it('puts what the student can enter first, then the same institution, then the closest field', () => {
    const a = programme(2, { name: 'A almost', necCode: '0613' });
    const b = programme(3, { name: 'B other university', necCode: '0613', institutionId: OTHER });
    const c = programme(4, { name: 'C same university, narrow', necCode: '0612' });
    const r = findPathways({
      target: degree,
      candidates: [a, b, c],
      requirements: [spmMaths(a.id, 'B+'), spmMaths(b.id, 'C'), spmMaths(c.id, 'C')],
      snapshot: spmLeaver('B'),
      ctx: { snapshot: spmLeaver('B'), subjectNames: new Map() },
      targetEligible: false,
    });
    expect(r.steps.find((s) => s.route === 'diploma')!.options.map((o) => [o.name, o.status])).toEqual([
      ['C same university, narrow', 'eligible'],
      ['B other university', 'eligible'],
      ['A almost', 'almost'],
    ]);
  });

  it('never offers a programme without a published requirement, and offers similar ones only when the target is out of reach', () => {
    const target = programme(1, { name: 'Diploma Sains Komputer', entryRoutes: ['spm'] });
    const unchecked = programme(2, { name: 'No requirement yet' });
    const similar = programme(3, { name: 'Diploma Teknologi Maklumat', necCode: '0611' });
    const base = { target, candidates: [unchecked, similar], requirements: [spmMaths(similar.id, 'C')], snapshot: spmLeaver('B'), ctx: { snapshot: spmLeaver('B'), subjectNames: new Map() } };
    expect(findPathways({ ...base, targetEligible: false }).similar.map((o) => o.name)).toEqual(['Diploma Teknologi Maklumat']);
    expect(findPathways({ ...base, targetEligible: true }).similar).toEqual([]);
  });

  it('takes no steps for a student past pre-university', () => {
    const preu: StudentSnapshot = { ...spmLeaver('B'), educationLevel: 'after_preu', higherQualification: 'stpm' };
    const r = findPathways({ target: degree, candidates: [], requirements: [], snapshot: preu, ctx: { snapshot: preu, subjectNames: new Map() }, targetEligible: false });
    expect(r.steps).toEqual([]);
  });
});
