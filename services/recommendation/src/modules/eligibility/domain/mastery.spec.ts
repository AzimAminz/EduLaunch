import type { PublishedRequirement, RequirementRuleDto, StudentSnapshot } from '@edulaunch/contracts';
import { EligibilityEngine } from './eligibility-engine.js';

const BM = '00000000-0000-4000-8000-000000000001';
const RBT = '00000000-0000-4000-8000-000000000002';
const ASK = '00000000-0000-4000-8000-000000000003';

const rule = (n: number, orGroup: number, subjectId: string | null, minGrade: string, more: Partial<RequirementRuleDto> = {}): RequirementRuleDto => ({
  id: `00000000-0000-4000-9000-00000000000${n}`, orGroup, conditionType: 'min_grade', subjectId, minGrade, minValue: null,
  officialText: `line ${n}`, part: 'special', section: null, subjectIds: [], minCount: null, necCodes: [], position: n, ...more,
});
const req = (rules: RequirementRuleDto[]): PublishedRequirement => ({
  requirementId: '00000000-0000-4000-8000-0000000000aa', programId: '00000000-0000-4000-8000-0000000000bb', entryRoute: 'form3', versionNo: 1, sourceCategory: null, rules,
});
const pupil = (rows: Array<[string, string, number | null]>): StudentSnapshot => ({
  studentId: '00000000-0000-4000-8000-0000000000cc', educationLevel: 'form1_3', isTargetBased: false, gradeScale: 'school',
  grades: rows.map(([subjectId, grade, masteryLevel]) => ({ subjectId, grade, scale: 'school' as const, masteryLevel })), cgpa: null, muetBand: null, riasec: null,
});
const check = (rules: RequirementRuleDto[], rows: Array<[string, string, number | null]>) => new EligibilityEngine().check(req(rules), { snapshot: pupil(rows), subjectNames: new Map() });

// Kolej Vokasional (Program Sijil): TP3 in Bahasa Melayu, and TP3 in RBT or Asas Sains Komputer.
const kv = [rule(1, 1, BM, 'TP3'), rule(2, 2, RBT, 'TP3'), rule(3, 2, ASK, 'TP3')];

describe('Tahap Penguasaan conditions', () => {
  it('compares the TP the student entered', () => {
    expect(check(kv, [[BM, 'E', 3], [RBT, 'D', 5]]).status).toBe('eligible');
    const short = check(kv, [[BM, 'A', 1], [RBT, 'A', 5]]);
    expect(short.status).toBe('not_yet');
    expect(short.groups[0]!.rules[0]).toMatchObject({ required: 'TP3', actual: 'TP1', passed: false });
  });

  it('is almost there one level short', () => {
    expect(check(kv, [[BM, 'C', 2], [RBT, 'C', 3]]).status).toBe('almost');
  });

  it('never reads a TP from the exam grade: without one the line is left to confirm', () => {
    const r = check(kv, [[BM, 'A', null], [RBT, 'A', 4]]);
    expect(r.status).toBe('eligible');
    expect(r.toConfirm).toEqual(['line 1']);
  });

  it('fails RBT or ASK on the subject the student takes, not on the one they do not', () => {
    const r = check(kv, [[BM, 'A', 4], [RBT, 'F', 1]]);
    expect(r.status).toBe('not_yet');
    expect(r.toConfirm).toEqual([]);
    expect(r.groups[1]!.rules.some((x) => x.unknown)).toBe(false);
  });

  it('leaves RBT or ASK to confirm when neither is entered', () => {
    const r = check(kv, [[BM, 'A', 4]]);
    expect(r.toConfirm).toEqual(['line 2', 'line 3']);
    expect(r.groups[1]!.rules.every((x) => x.unknown)).toBe(true);
  });

  it('checks a grade and a TP of the same subject apart', () => {
    const stem = [rule(1, 1, BM, 'C'), rule(2, 2, BM, 'TP4')];
    expect(check(stem, [[BM, 'C', 4]]).status).toBe('eligible');
    expect(check(stem, [[BM, 'E', 4]]).status).toBe('not_yet');
    expect(check(stem, [[BM, 'B', 2]]).status).toBe('not_yet');
  });

  it('counts the listed subjects at a TP, leaving those without one to confirm', () => {
    const list = [rule(1, 1, null, 'TP3', { conditionType: 'subjects_from_list', subjectIds: [BM, RBT], minCount: 2 })];
    expect(check(list, [[BM, 'C', 3], [RBT, 'C', 4]]).status).toBe('eligible');
    expect(check(list, [[BM, 'C', 3], [RBT, 'C', null]]).toConfirm).toEqual(['line 1']);
    expect(check(list, [[BM, 'C', 3], [RBT, 'C', 2]]).status).not.toBe('eligible');
  });
});
