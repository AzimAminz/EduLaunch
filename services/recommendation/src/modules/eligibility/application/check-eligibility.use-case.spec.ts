import type { PublishedRequirement, StudentSnapshot } from '@edulaunch/contracts';
import { CheckEligibility } from './check-eligibility.use-case.js';
import type { CatalogueGateway, ProfileGateway } from '../../recommendations/application/ports.js';

const programId = '00000000-0000-4000-8000-0000000000bb';
const bm = '00000000-0000-4000-8000-000000000001';
const caller = { userId: 'u1', role: 'student' as const };

const spmRequirement: PublishedRequirement = {
  requirementId: '00000000-0000-4000-8000-0000000000aa',
  programId,
  entryRoute: 'spm',
  versionNo: 1,
  sourceCategory: null,
  rules: [
    {
      id: '00000000-0000-4000-9000-000000000001',
      orGroup: 1,
      conditionType: 'min_grade',
      subjectId: bm,
      minGrade: 'C',
      minValue: null,
      officialText: null,
      part: 'special',
      section: null,
      subjectIds: [],
      minCount: null,
      necCodes: [],
      position: 0,
    },
  ],
};

const snapshot = (over: Partial<StudentSnapshot> = {}): StudentSnapshot => ({
  studentId: '00000000-0000-4000-8000-0000000000cc',
  educationLevel: 'after_spm',
  isTargetBased: false,
  gradeScale: 'spm',
  grades: [{ subjectId: bm, grade: 'B', scale: 'spm' }],
  cgpa: null,
  muetBand: null,
  riasec: null,
  ...over,
});

function useCase(requirements: PublishedRequirement[], student: StudentSnapshot) {
  const profile = { studentIdFor: async () => student.studentId, snapshot: async () => student } as unknown as ProfileGateway;
  const catalogue = { publishedRequirements: async () => requirements, subjectNames: async () => new Map([[bm, 'Bahasa Melayu']]) } as unknown as CatalogueGateway;
  return new CheckEligibility(profile, catalogue);
}

describe('CheckEligibility', () => {
  it('checks the student against the requirement for their route', async () => {
    const answer = await useCase([spmRequirement], snapshot()).execute({ caller, programId });
    expect(answer).toMatchObject({ state: 'checked', entryRoute: 'spm', status: 'eligible', isTargetBased: false });
  });

  it('marks results based on SPM targets', async () => {
    const answer = await useCase([spmRequirement], snapshot({ educationLevel: 'form4_5', isTargetBased: true })).execute({ caller, programId });
    expect(answer).toMatchObject({ state: 'checked', isTargetBased: true });
  });

  it('never guesses without a verified requirement', async () => {
    expect(await useCase([], snapshot()).execute({ caller, programId })).toEqual({ state: 'no_requirement' });
  });

  it('says when the programme has nothing for the student route', async () => {
    const answer = await useCase([spmRequirement], snapshot({ educationLevel: 'after_preu', higherQualification: 'stpm' })).execute({ caller, programId });
    expect(answer).toEqual({ state: 'no_route', routes: ['spm'], askUniversity: false });
  });

  it('asks for results when none are confirmed', async () => {
    const answer = await useCase([spmRequirement], snapshot({ grades: [] })).execute({ caller, programId });
    expect(answer).toEqual({ state: 'no_results', entryRoute: 'spm', missing: 'grades' });
  });

  it('names the grade that would get the student in, and their grades to try others', async () => {
    const answer = await useCase([spmRequirement], snapshot({ grades: [{ subjectId: bm, grade: 'D', scale: 'spm' }] })).execute({ caller, programId });
    expect(answer).toMatchObject({ state: 'checked', status: 'almost', improve: [{ subjectId: bm, from: 'D', to: 'C' }], grades: [{ subjectId: bm, grade: 'D', scale: 'spm' }] });
  });

  it('checks again with grades to try, without saving them', async () => {
    const student = snapshot({ grades: [{ subjectId: bm, grade: 'D', scale: 'spm' }] });
    const answer = await useCase([spmRequirement], student).execute({ caller, programId, overrides: [{ subjectId: bm, grade: 'c' }] });
    expect(answer).toMatchObject({ state: 'checked', status: 'eligible', improve: null });
    expect(student.grades[0]!.grade).toBe('D');
  });

  it('refuses a grade not on the subject scale, or a subject the student does not have', async () => {
    const uc = useCase([spmRequirement], snapshot());
    await expect(uc.execute({ caller, programId, overrides: [{ subjectId: bm, grade: 'Z' }] })).rejects.toThrow(/not a grade/);
    await expect(uc.execute({ caller, programId, overrides: [{ subjectId: '00000000-0000-4000-8000-000000000002', grade: 'A' }] })).rejects.toThrow(/subjects in your results/);
  });

  it('marks a diploma route that lists Syarat Am only, until a Syarat Khas line is added; it is not a DVM route', async () => {
    const line = spmRequirement.rules[0]!;
    const diploma: PublishedRequirement = { ...spmRequirement, entryRoute: 'diploma', rules: [{ ...line, part: 'general' }] };
    const student = snapshot({ educationLevel: 'after_preu', higherQualification: 'diploma' });
    expect(await useCase([diploma], student).execute({ caller, programId })).toMatchObject({ status: 'eligible', generalOnly: true });
    expect(await useCase([diploma], { ...student, higherQualification: 'dvm' }).execute({ caller, programId })).toEqual({ state: 'no_route', routes: ['diploma'], askUniversity: false });
    const withSpecial = { ...diploma, rules: [...diploma.rules, { ...line, id: '00000000-0000-4000-9000-000000000002', orGroup: 2 }] };
    expect(await useCase([withSpecial], student).execute({ caller, programId })).toMatchObject({ status: 'eligible', generalOnly: false });
    expect(await useCase([spmRequirement], snapshot()).execute({ caller, programId })).toMatchObject({ generalOnly: false });
  });
});
