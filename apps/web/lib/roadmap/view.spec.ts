import { describe, expect, it } from 'vitest';
import en from '@/dictionaries/en.json';
import ms from '@/dictionaries/ms.json';
import type { CareersAnswer } from '../catalogue/api';
import type { Dictionary } from '../i18n/locale';
import { Qualifications, type Route } from './types';
import { careerTiers, reasonTexts, routeViews, tierOf, tipFor } from './view';

const dict = ms as unknown as Dictionary;
const words = { t: dict.roadmap, rules: dict.eligibility, subjects: new Map([['m', 'Matematik'], ['f', 'Fizik']]) };
const group = (code: string, salaries: Array<[string, number]> = []) => ({ code, title: code, titleEn: `${code} en`, critical: false, salaries: salaries.map(([qualification, amount]) => ({ qualification, amount })), occupations: [] });
const answer = (...groups: ReturnType<typeof group>[]): CareersAnswer => ({ match: 'exact', release: null, groups });

describe('careerTiers', () => {
  it('places careers by the qualification they start from; managers come after experience', () => {
    const tiers = careerTiers([answer(group('1511', [['Diploma', 3000], ['Ijazah', 3490]]), group('2512', [['Ijazah', 3500]]), group('3512'), group('5321')), answer(group('2512'))], 'ms');
    expect(tiers.degree.map((c) => [c.code, c.salary])).toEqual([['2512', 3500]]);
    expect(tiers.diploma.map((c) => c.code)).toEqual(['3512']);
    expect(tiers.skills.map((c) => c.code)).toEqual(['5321']);
    expect(tiers.senior).toEqual([{ code: '1511', title: '1511', label: '1511', salary: null, critical: false }]);
  });

  it('lists a profession under the diploma only with a published diploma salary', () => {
    expect(careerTiers([answer(group('2221', [['Diploma', 2700], ['Ijazah', 3170]]))], 'en').diploma).toEqual([{ code: '2221', title: '2221 en', label: '2221', salary: 2700, critical: false }]);
  });

  it('gives pre-university qualifications no careers', () => {
    for (const q of ['foundation', 'matriculation', 'stpm', 'a_level', 'ib', 'stam', 'spm', 'igcse', 'o_level'] as const) expect(tierOf(q)).toBeNull();
  });
});

const met = { passed: true, rules: [{ type: 'min_grade' as const, subjectId: 'm', required: 'C', actual: 'B', passed: true }] };
const unmet = { passed: false, rules: [{ type: 'min_grade' as const, subjectId: 'f', required: 'B', actual: 'D', passed: false }] };
const route: Route = {
  key: 'foundation', standing: 'not_yet', narrow: false, spm: { total: 10, eligible: 2, almost: 1, closest: [met, unmet] },
  steps: [
    { qualification: 'foundation', standing: 'eligible', reach: { total: 4, eligible: 4, almost: 0, closest: [met] }, conditions: null, work: false },
    { qualification: 'degree', standing: 'later', reach: null, work: true, conditions: { programmes: 10, cgpa: { lowest: 2, demanding: 3 }, muet: { lowest: 2, demanding: 3 }, streams: [], generalOnly: false } },
  ],
};

describe('routeViews', () => {
  it('shows what the degrees ask of SPM before the student chooses a foundation, unmet first', () => {
    const [first, degree] = routeViews([route], words, 'spm')[0]!.steps;
    expect(first!.position).toEqual(['Anda memenuhi syarat 4 daripada 4 program Asasi berkaitan.', 'SPM anda memenuhi syarat 2 daripada 10 ijazah dalam bidang ini.']);
    expect(first!.requirements.map((r) => r.met)).toEqual([false, true]);
    // The foundation would take them, but its degrees would not: the stop says so.
    expect(first!.status).toBe('Belum cukup syarat');
    expect(degree!.notes).toContain('PNGK paling rendah 2.00. Program yang lebih ketat meminta 3.00.');
  });

  it('names the streams the degrees accept, on matriculation and STPM only', () => {
    const accepts = { ...route.steps[1]!, conditions: { ...route.steps[1]!.conditions!, streams: [{ stream: 'science', count: 8 }, { stream: 'unknown', count: 1 }] } };
    const through = (key: 'matriculation' | 'foundation') => routeViews([{ ...route, key, steps: [{ ...route.steps[0]!, qualification: key }, accepts] }], words, 'spm')[0]!.steps[0]!.streams;
    expect(through('matriculation')).toEqual([{ id: 'science', name: 'Sains', count: '8 ijazah' }]);
    expect(through('foundation')).toEqual([]);
  });

  it('judges no Form 1 to 3 student', () => {
    expect(routeViews([route], words, 'lower_secondary')[0]).toMatchObject({ status: 'Masih terbuka', tone: 'idle' });
  });

  it('has words for every qualification in both languages', () => {
    for (const d of [ms, en]) for (const q of Qualifications) expect((d.roadmap.qualifications as Record<string, { what: string }>)[q]?.what).toBeTruthy();
  });
});

it('words the reasons and leaves the standing to its own label', () => {
  expect(reasonTexts([{ code: 'interest', level: 'high', types: ['I', 'C'] }, { code: 'standing', standing: 'eligible' }, { code: 'improve', subjects: ['m'] }], words, (x) => x)).toEqual(['Minat I dan C anda sangat sesuai di sini.', 'Beri lebih masa kepada Matematik.']);
});

it('picks a study tip by subject', () => {
  expect(['Matematik Tambahan', 'Prinsip Perakaunan', 'Kimia', 'Bahasa Inggeris', 'Sejarah'].map(tipFor)).toEqual(['numbers', 'numbers', 'science', 'language', 'facts']);
});
