import { describe, expect, it } from 'vitest';
import { groupCareers, MAX_OCCUPATIONS, type OccupationRow } from './careers.js';

const row = (code: string, over: Partial<OccupationRow> = {}): OccupationRow => ({
  code, title: `Occupation ${code}`, titleEn: null, tvet: false, unitCode: code.slice(0, 4), unitTitle: `Unit ${code.slice(0, 4)}`, unitTitleEn: null, critical: false, salaries: [], ...over,
});

describe('groupCareers', () => {
  it('groups occupations under their unit group, the biggest groups first, then critical ones', () => {
    const groups = groupCareers([row('2512-01'), row('2511-01'), row('2511-02'), row('2513-01', { critical: true }), row('2511-02')]);
    expect(groups.map((g) => g.code)).toEqual(['2511', '2513', '2512']);
    expect(groups[0]!.occupations.map((o) => o.code)).toEqual(['2511-01', '2511-02']);
  });

  it('keeps the list short', () => {
    const many = Array.from({ length: 10 }, (_, i) => row(`2511-${String(i + 1).padStart(2, '0')}`));
    expect(groupCareers(many)[0]!.occupations).toHaveLength(MAX_OCCUPATIONS);
  });
});
