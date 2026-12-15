import type { PublishedRequirement, RequirementRuleDto, StudentSnapshot } from '@edulaunch/contracts';
import { describe, expect, it } from 'vitest';
import { EligibilityEngine } from './eligibility-engine.js';
import { suggestImprovements, withGrades } from './what-if.js';

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const [BM, MATH, SCI, HIST, PHYS] = [id(1), id(2), id(3), id(4), id(5)];

const rule = (n: number, over: Partial<RequirementRuleDto>): RequirementRuleDto => ({
  id: id(40 + n), orGroup: n, conditionType: 'min_grade', subjectId: null, minGrade: null, minValue: null, officialText: null, part: 'special', section: null, subjectIds: [], minCount: null, necCodes: [], position: n, ...over,
});
const requirement = (rules: RequirementRuleDto[], n = 90): PublishedRequirement => ({ requirementId: id(n), programId: id(80), entryRoute: 'spm', versionNo: 1, sourceCategory: null, rules });
const student = (grades: Record<string, string>): StudentSnapshot => ({
  studentId: id(99), educationLevel: 'after_spm', isTargetBased: false, gradeScale: 'spm', grades: Object.entries(grades).map(([subjectId, grade]) => ({ subjectId, grade })), cgpa: null, muetBand: null, riasec: null,
});
const ctx = (snapshot: StudentSnapshot) => ({ snapshot, subjectNames: new Map<string, string>() });

describe('withGrades', () => {
  it('replaces grades of subjects the student has and ignores others', () => {
    const s = withGrades(student({ [BM]: 'C' }), [{ subjectId: BM, grade: 'a' }, { subjectId: MATH, grade: 'A' }]);
    expect(s.grades).toEqual([{ subjectId: BM, grade: 'A' }]);
  });
});

describe('suggestImprovements', () => {
  it('names the one grade to raise for a minimum grade', () => {
    const s = student({ [BM]: 'C', [MATH]: 'C' });
    const r = suggestImprovements([requirement([rule(1, { subjectId: MATH, minGrade: 'B' })])], s, ctx(s));
    expect(r).toEqual([{ subjectId: MATH, from: 'C', to: 'B' }]);
  });

  it('raises the subjects closest to a credit when credits are short', () => {
    const s = student({ [BM]: 'C', [MATH]: 'D', [SCI]: 'G', [HIST]: 'C' });
    const r = suggestImprovements([requirement([rule(1, { conditionType: 'min_credits', minValue: 3, minGrade: 'C' })])], s, ctx(s));
    expect(r).toEqual([{ subjectId: MATH, from: 'D', to: 'C' }]);
  });

  it('prefers a raise that meets two lines at once', () => {
    const s = student({ [BM]: 'C', [MATH]: 'D', [SCI]: 'D', [HIST]: 'C' });
    const rules = [rule(1, { subjectId: SCI, minGrade: 'C' }), rule(2, { conditionType: 'min_credits', minValue: 3, minGrade: 'C' })];
    expect(suggestImprovements([requirement(rules)], s, ctx(s))).toEqual([{ subjectId: SCI, from: 'D', to: 'C' }]);
  });

  it('picks the requirement (category) that needs the least', () => {
    const s = student({ [BM]: 'C', [MATH]: 'C' });
    const hard = requirement([rule(1, { subjectId: MATH, minGrade: 'A' })], 91);
    const easy = requirement([rule(1, { subjectId: MATH, minGrade: 'C+' })], 92);
    expect(suggestImprovements([hard, easy], s, ctx(s))).toEqual([{ subjectId: MATH, from: 'C', to: 'C+' }]);
  });

  it('gives nothing when raising grades cannot help (a subject not taken) or nothing is missing', () => {
    const s = student({ [BM]: 'C' });
    expect(suggestImprovements([requirement([rule(1, { subjectId: PHYS, minGrade: 'C' })])], s, ctx(s))).toBeNull();
    expect(suggestImprovements([requirement([rule(1, { subjectId: BM, minGrade: 'C' })])], s, ctx(s))).toBeNull();
  });
});

describe('almost eligible', () => {
  const engine = new EligibilityEngine();
  it('counts one grade one step short as almost, even when it fails two lines', () => {
    const s = student({ [BM]: 'D', [HIST]: 'C' });
    const rules = [rule(1, { subjectId: BM, minGrade: 'C' }), rule(2, { conditionType: 'min_credits', minValue: 2, minGrade: 'C' })];
    expect(engine.check(requirement(rules), ctx(s)).status).toBe('almost');
  });

  it('keeps not yet when two grades must rise', () => {
    const s = student({ [BM]: 'D', [MATH]: 'D' });
    const rules = [rule(1, { subjectId: BM, minGrade: 'C' }), rule(2, { subjectId: MATH, minGrade: 'C' })];
    expect(engine.check(requirement(rules), ctx(s)).status).toBe('not_yet');
  });
});
