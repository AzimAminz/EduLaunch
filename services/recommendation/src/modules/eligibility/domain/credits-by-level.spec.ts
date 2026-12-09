import type { PublishedRequirement, RequirementRuleDto, StudentSnapshot } from '@edulaunch/contracts';
import { describe, expect, it } from 'vitest';
import { EligibilityEngine } from './eligibility-engine.js';

const s = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;

const credits = (section: string | null, minGrade: string, count: number): RequirementRuleDto => ({
  id: '00000000-0000-4000-9000-000000000001',
  orGroup: 1,
  conditionType: 'min_credits',
  subjectId: null,
  minGrade,
  minValue: count,
  officialText: 'Mendapat sekurang-kurangnya Gred B- dalam mana-mana DUA (2) mata pelajaran',
  part: 'special',
  section,
  subjectIds: [],
  minCount: null,
  necCodes: [],
  position: 0,
});

const req = (rule: RequirementRuleDto): PublishedRequirement => ({ requirementId: s(90), programId: s(91), entryRoute: 'matrikulasi', versionNo: 1, sourceCategory: null, rules: [rule] });

// SPM: all A; matriculation: one B, one C.
const student: StudentSnapshot = {
  studentId: s(92),
  educationLevel: 'after_preu',
  isTargetBased: false,
  gradeScale: 'spm',
  grades: [
    { subjectId: s(1), grade: 'A', scale: 'spm' },
    { subjectId: s(2), grade: 'A', scale: 'spm' },
    { subjectId: s(3), grade: 'A', scale: 'spm' },
    { subjectId: s(4), grade: 'B', scale: 'matriculation' },
    { subjectId: s(5), grade: 'C', scale: 'matriculation' },
  ],
  higherQualification: 'matriculation',
  cgpa: 3.2,
  muetBand: null,
  riasec: null,
};

const engine = new EligibilityEngine();
const status = (rule: RequirementRuleDto) => engine.check(req(rule), { snapshot: student, subjectNames: new Map() }).status;

describe('credits at the level a line is written for', () => {
  it('counts matriculation or foundation grades under a MATRIKULASI / ASASI section', () => {
    expect(status(credits('MATRIKULASI / ASASI', 'B-', 2))).toBe('almost'); // one B, one C
    expect(status(credits('MATRIKULASI / ASASI', 'C', 2))).toBe('eligible');
  });

  it('still counts SPM grades when no level is given', () => {
    expect(status(credits(null, 'C', 3))).toBe('eligible');
  });

  it('counts STPM grades under an STPM section (none here)', () => {
    expect(status(credits('STPM', 'B-', 1))).toBe('almost');
  });
});
