import { describe, expect, it } from 'vitest';
import { degreeOptions, diplomaCareers, diplomaRecord, isDiplomaHolder, payCompared, salaryRange } from './after-diploma';

const record = (over: Partial<Parameters<typeof diplomaRecord>[0][number]>) => ({
  id: 'r',
  qualification: 'diploma',
  kind: 'actual',
  examYear: 2025,
  necCode: '0613',
  programmeName: 'Diploma Sains Komputer',
  status: 'confirmed',
  ...over,
});

const rec = (eligibility: 'eligible' | 'almost' | 'not_yet', studyLevel: string, continuity: number | null, score = 0) => ({
  eligibility,
  score,
  details: { studyLevel, continuity: continuity === null ? null : { score: continuity } },
});

describe('isDiplomaHolder', () => {
  it('is true for Diploma, DVM and DKM holders only', () => {
    expect(isDiplomaHolder('after_preu', 'diploma')).toBe(true);
    expect(isDiplomaHolder('after_preu', 'dkm')).toBe(true);
    expect(isDiplomaHolder('after_preu', 'stpm')).toBe(false);
    expect(isDiplomaHolder('after_spm', 'diploma')).toBe(false);
  });
});

describe('diplomaRecord', () => {
  it('takes the confirmed diploma result before a draft, and ignores other qualifications', () => {
    const records = [record({ id: 'draft', status: 'draft', examYear: 2026 }), record({ id: 'spm', qualification: 'spm' }), record({ id: 'ok' })];
    expect(diplomaRecord(records)?.id).toBe('ok');
  });

  it('is null without a diploma result', () => {
    expect(diplomaRecord([record({ qualification: 'stpm' })])).toBeNull();
  });
});

describe('degreeOptions', () => {
  it('keeps reachable degrees, eligible first, then the best continuation of the diploma', () => {
    const items = [rec('almost', 'degree', 0.9), rec('eligible', 'degree', 0.2), rec('eligible', 'degree', 0.8), rec('not_yet', 'degree', 1), rec('eligible', 'diploma', 1)];
    expect(degreeOptions(items).map((i) => [i.eligibility, i.details.continuity?.score])).toEqual([
      ['eligible', 0.8],
      ['eligible', 0.2],
      ['almost', 0.9],
    ]);
  });
});

describe('salaryRange', () => {
  const groups = [
    { code: '2512', salaries: [{ qualification: 'Diploma', amount: 2000 }, { qualification: 'Ijazah', amount: 3200 }] },
    { code: '3512', salaries: [{ qualification: 'Diploma', amount: 1800 }] },
    { code: '2513', salaries: [] },
  ];

  it('gives the lowest and highest starting salary per qualification line', () => {
    expect(salaryRange(groups, 'diploma')).toEqual({ min: 1800, max: 2000 });
    expect(salaryRange(groups, 'degree')).toEqual({ min: 3200, max: 3200 });
  });

  it('is null when KESUMA lists none', () => {
    expect(salaryRange([groups[2]!], 'diploma')).toBeNull();
  });
});

describe('diplomaCareers and payCompared', () => {
  const groups = [
    { code: '1330', salaries: [{ qualification: 'Ijazah', amount: 4000 }] },
    { code: '3512', salaries: [{ qualification: 'Diploma', amount: 1800 }] },
    { code: '2512', salaries: [{ qualification: 'Diploma', amount: 2000 }, { qualification: 'Ijazah', amount: 3200 }] },
  ];

  it('starts with the careers KESUMA gives a diploma salary for', () => {
    expect(diplomaCareers(groups).map((g) => g.code)).toEqual(['3512', '2512']);
    expect(diplomaCareers([groups[0]!]).map((g) => g.code)).toEqual(['1330']);
  });

  it('compares the two salaries on the same careers only', () => {
    expect(payCompared(groups)).toEqual({ diploma: { min: 2000, max: 2000 }, degree: { min: 3200, max: 3200 } });
    expect(payCompared(groups.slice(0, 2))).toBeNull();
  });
});
