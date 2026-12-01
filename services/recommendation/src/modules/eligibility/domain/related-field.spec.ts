import { necMatches, type PublishedRequirement, type RequirementRuleDto, type StudentSnapshot } from '@edulaunch/contracts';
import { describe, expect, it } from 'vitest';
import { EligibilityEngine } from './eligibility-engine.js';

const computing = '00000000-0000-4000-8000-0000000000f1';
const business = '00000000-0000-4000-8000-0000000000f2';
// NEC field -> the broad catalogue field it belongs to.
const necField = new Map([
  ['0610', computing],
  ['0612', computing],
  ['0613', computing],
  ['0411', business],
]);

const line = (necCodes: string[], orGroup = 1): RequirementRuleDto => ({
  id: `00000000-0000-4000-9000-00000000000${orGroup}`,
  orGroup,
  conditionType: 'related_field',
  subjectId: null,
  minGrade: null,
  minValue: null,
  officialText: 'Diploma dalam bidang Sains Komputer atau bidang berkaitan',
  part: 'special',
  section: null,
  subjectIds: [],
  minCount: null,
  necCodes,
  position: 0,
});

const requirement = (rules: RequirementRuleDto[]): PublishedRequirement => ({
  requirementId: '00000000-0000-4000-8000-0000000000aa',
  programId: '00000000-0000-4000-8000-0000000000bb',
  entryRoute: 'diploma',
  versionNo: 1,
  sourceCategory: null,
  rules,
});

const holder = (prior: { necCode?: string | null; fieldId?: string | null; fieldName?: string | null } | null): StudentSnapshot => ({
  studentId: '00000000-0000-4000-8000-0000000000cc',
  educationLevel: 'after_preu',
  isTargetBased: false,
  gradeScale: 'spm',
  grades: [],
  higherQualification: 'diploma',
  cgpa: 3.1,
  muetBand: null,
  riasec: null,
  priorStudy: prior ? { qualification: 'diploma', necCode: prior.necCode ?? null, fieldId: prior.fieldId ?? null, fieldName: prior.fieldName ?? null, programmeName: null, stream: null } : null,
});

const engine = new EligibilityEngine();
const check = (rules: RequirementRuleDto[], s: StudentSnapshot) => engine.check(requirement(rules), { snapshot: s, subjectNames: new Map(), necField });

describe('NEC codes', () => {
  it('match the exact field, or a whole group for a code ending in 0', () => {
    expect(necMatches(['0613'], '0613')).toBe(true);
    expect(necMatches(['0613'], '0612')).toBe(false);
    expect(necMatches(['0610'], '0612')).toBe(true); // 061x: ICT, not further defined
    expect(necMatches(['0600'], '0688')).toBe(true); // 06xx
    expect(necMatches(['0610'], '0711')).toBe(false);
  });
});

describe('related field (Diploma dalam bidang berkaitan)', () => {
  it('passes when the diploma is in a listed NEC field', () => {
    const r = check([line(['0613', '0612'])], holder({ necCode: '0613', fieldId: computing }));
    expect(r.status).toBe('eligible');
    expect(r.groups[0]!.rules[0]).toMatchObject({ type: 'related_field', actual: '0613', passed: true });
  });

  it('does not pass when the diploma is in another NEC field', () => {
    const r = check([line(['0613'])], holder({ necCode: '0411', fieldId: business }));
    expect(r.status).toBe('not_yet');
    expect(r.toConfirm).toEqual([]);
  });

  it('asks to confirm when only the broad field is known and it matches', () => {
    const r = check([line(['0613'])], holder({ fieldId: computing }));
    expect(r.status).toBe('eligible');
    expect(r.toConfirm).toEqual(['Diploma dalam bidang Sains Komputer atau bidang berkaitan']);
    expect(r.groups[0]!.rules[0]).toMatchObject({ passed: false, unknown: true });
  });

  it('does not pass when the broad field is known and is another one', () => {
    const r = check([line(['0613'])], holder({ fieldId: business }));
    expect(r.status).toBe('not_yet');
  });

  it('asks to confirm a field the student typed, which is not in the catalogue', () => {
    const r = check([line(['0613'])], holder({ fieldName: 'Animasi 3D' }));
    expect(r.status).toBe('eligible');
    expect(r.toConfirm).toHaveLength(1);
  });

  it('a confirmed alternative still lets the group pass on another line', () => {
    const credits: RequirementRuleDto = { ...line([], 1), id: '00000000-0000-4000-9000-000000000009', conditionType: 'min_cgpa', minValue: 2.5, necCodes: [] };
    const r = check([line(['0613'], 1), credits], holder({ fieldName: 'Animasi 3D' }));
    expect(r.status).toBe('eligible');
    expect(r.toConfirm).toEqual([]);
  });
});
