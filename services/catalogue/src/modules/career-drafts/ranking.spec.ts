import { candidateText, fieldQuery, rank, weeklyDue } from './ranking.js';

describe('career draft ranking', () => {
  it('describes a field by its name, programmes and listed careers, without repeats', () => {
    const q = fieldQuery('Architecture not further defined', [
      { name: 'Diploma Seni Bina', careers: ['Arkitek', 'Pelukis pelan'] },
      { name: 'Diploma Seni Bina', careers: ['Arkitek'] },
    ]);
    expect(q).toBe('Architecture not further defined; Diploma Seni Bina; Arkitek; Pelukis pelan');
  });

  it('puts both titles in the text the model reads', () => {
    expect(candidateText({ code: '2161-01', title: 'Arkitek', titleEn: 'Architect' })).toBe('Arkitek (Architect)');
    expect(candidateText({ code: '2161-01', title: 'Arkitek', titleEn: null })).toBe('Arkitek');
  });

  it('orders by score, then code, and caps the list', () => {
    const c = [
      { code: '3', title: 'c', titleEn: null },
      { code: '1', title: 'a', titleEn: null },
      { code: '2', title: 'b', titleEn: null },
    ];
    expect(rank(c, [0.5, 0.9, 0.5], 2).map((x) => x.code)).toEqual(['1', '2']);
  });
});

describe('weeklyDue', () => {
  const now = new Date('2026-12-15T00:00:00Z');
  it('runs when it never ran, or a week after the last time', () => {
    expect(weeklyDue(null, now)).toBe(true);
    expect(weeklyDue(new Date('2026-12-08T00:00:00Z'), now)).toBe(true);
    expect(weeklyDue(new Date('2026-12-08T00:00:01Z'), now)).toBe(false);
  });
});
