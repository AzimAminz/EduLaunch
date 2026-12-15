import { describe, expect, it } from 'vitest';
import { awaitsChoice, careerSuggestions, careerView, searchIsLate, type CareerFieldView } from './careers';

const draft = (status: 'pending' | 'approved' | 'rejected') => ({ occupationCode: '2511-04', title: 'x', titleEn: null, unitTitle: 'y', score: 0.8, status, decidedAt: null });

describe('awaitsChoice', () => {
  it('is true only while nothing of the field has been decided', () => {
    expect(awaitsChoice({ isGap: true, drafts: [draft('pending'), draft('pending')] })).toBe(true);
    expect(awaitsChoice({ isGap: true, drafts: [draft('approved'), draft('pending')] })).toBe(false);
    expect(awaitsChoice({ isGap: true, drafts: [draft('rejected')] })).toBe(false);
    expect(awaitsChoice({ isGap: true, drafts: [] })).toBe(false);
    expect(awaitsChoice({ isGap: false, drafts: [draft('pending')] })).toBe(false);
  });
});

describe('careerView', () => {
  const field = (name: string, over: Partial<CareerFieldView> = {}): CareerFieldView => ({ nec: '0000', name, programmes: [], options: [], waiting: false, ...over });
  const option = (title: string, chosen: boolean) => ({ code: title, title, unit: '', chosen });
  const fields = [field('Biologi', { options: [option('Juruteknik', true), option('Guru', false)] }), field('Seni'), field('Undang-undang', { waiting: true, programmes: ['Diploma Syariah'] })];
  const names = (...a: Parameters<typeof careerView>) => careerView(...a).map((f) => f.name);

  it('puts undecided fields first and filters by what was decided', () => {
    expect(names(fields, 'all', '')).toEqual(['Undang-undang', 'Biologi', 'Seni']);
    expect(names(fields, 'chosen', '')).toEqual(['Biologi']);
    expect(names(fields, 'nearest', '')).toEqual(['Seni']);
  });
  it('searches fields, programmes and chosen careers, not mere proposals', () => {
    expect(names(fields, 'all', 'syariah')).toEqual(['Undang-undang']);
    expect(names(fields, 'all', 'juruteknik')).toEqual(['Biologi']);
    expect(names(fields, 'all', 'guru')).toEqual([]);
  });
  it('sorts by name either way or by how many programmes use the field', () => {
    expect(names(fields, 'all', '', 'name')).toEqual(['Biologi', 'Seni', 'Undang-undang']);
    expect(names(fields, 'all', '', 'nameDesc')).toEqual(['Undang-undang', 'Seni', 'Biologi']);
    expect(names(fields, 'all', '', 'programmes')).toEqual(['Undang-undang', 'Biologi', 'Seni']);
  });
  it('suggests fields at first, then anything that can be found, best start first', () => {
    expect(careerSuggestions(fields, '').map((s) => s.text)).toEqual(['Undang-undang', 'Biologi', 'Seni']);
    expect(careerSuggestions(fields, 'juru')).toEqual([{ kind: 'career', text: 'Juruteknik' }]);
    expect(careerSuggestions(fields, 's').map((s) => s.text)).toEqual(['Seni', 'Diploma Syariah']);
    expect(careerSuggestions(fields, 'seni')).toEqual([]);
  });
});

it('a missed weekly search is late', () => {
  const now = Date.parse('2026-12-15T00:00:00Z');
  expect(searchIsLate(null, now)).toBe(true);
  expect(searchIsLate(new Date('2026-12-06T00:00:00Z'), now)).toBe(true);
  expect(searchIsLate(new Date('2026-12-08T00:00:00Z'), now)).toBe(false);
});
