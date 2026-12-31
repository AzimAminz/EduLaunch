import { MatchScorer, OfferChanceEstimator, activityNudges, fitLevel, interestFit, nudgedFit, sharedTypes } from './scoring.js';

describe('OfferChanceEstimator', () => {
  const est = new OfferChanceEstimator();
  it('uses margin bands against the last three years', () => {
    expect(est.estimate(80, [70, 74, 76, 75]).band).toBe('high'); // avg of last 3 = 75, margin +5
    expect(est.estimate(74, [75, 75, 75]).band).toBe('medium');
    expect(est.estimate(70, [75, 75, 75]).band).toBe('low');
  });
  it('includes the edge of each band (+3 is high, -2 is medium) and leaves out years before the last three', () => {
    expect(est.estimate(78, [75, 75, 75]).band).toBe('high');
    expect(est.estimate(77.9, [75, 75, 75]).band).toBe('medium');
    expect(est.estimate(73, [75, 75, 75]).band).toBe('medium');
    expect(est.estimate(72.9, [75, 75, 75]).band).toBe('low');
    expect(est.estimate(80, [10, 75, 75, 75]).margin).toBe(5);
  });
  it('says "no data" instead of guessing', () => {
    expect(est.estimate(80, [])).toEqual({ band: 'no_data', margin: null });
  });
});

describe('MatchScorer', () => {
  it('weights interests 40, subject strength 35 and earlier study 25 by default, and rejects weights that do not add up to 100', () => {
    expect(new MatchScorer().score({ interestFit: 1, academicStrength: 1, continuity: 1, offerChance: 'high', preferenceSignal: 1 })).toBe(100);
    expect(new MatchScorer().score({ interestFit: 1, academicStrength: 0, continuity: 0, offerChance: 'no_data', preferenceSignal: 0 })).toBe(40);
    expect(() => new MatchScorer({ interest: 50, academic: 30, continuity: 0, offer: 15, preference: 10 })).toThrow(/add up to 100/);
  });

  it('gives the earlier-study weight to interests and subjects when nothing is known about it', () => {
    expect(new MatchScorer().score({ interestFit: 1, academicStrength: 0, continuity: null, offerChance: 'no_data', preferenceSignal: 0 })).toBe(53);
    expect(new MatchScorer().score({ interestFit: 0, academicStrength: 1, continuity: null, offerChance: 'no_data', preferenceSignal: 0 })).toBe(47);
  });
});

describe('interestFit', () => {
  it('is 1 for identical profiles and neutral without data', () => {
    const p = { R: 3, I: 5, A: 1, S: 1, E: 1, C: 2 };
    expect(interestFit(p, p)).toBeCloseTo(1);
    expect(interestFit(null, p)).toBe(0.5);
  });
});

describe('interestFit (shape of the profiles)', () => {
  const computing = { R: 3, I: 5, A: 2, S: 1, E: 2, C: 4 };
  const education = { R: 1, I: 2, A: 3, S: 5, E: 2, C: 2 };
  it('tells fields apart for a student who answers high overall', () => {
    const investigative = { R: 15, I: 20, A: 12, S: 10, E: 11, C: 17 };
    expect(interestFit(investigative, computing)).toBeGreaterThan(0.9);
    expect(interestFit(investigative, education)).toBeLessThan(0.4);
  });
  it('is neutral for a flat profile', () => {
    expect(interestFit({ R: 10, I: 10, A: 10, S: 10, E: 10, C: 10 }, computing)).toBe(0.5);
  });
});

describe('fitLevel and sharedTypes', () => {
  it('labels the fit', () => {
    expect([fitLevel(0.9), fitLevel(0.6), fitLevel(0.3)]).toEqual(['high', 'medium', 'low']);
    expect([fitLevel(0.75), fitLevel(0.749), fitLevel(0.55), fitLevel(0.549)]).toEqual(['high', 'medium', 'medium', 'low']);
  });
  it("names the student's top types the field also leans on, strongest first", () => {
    const student = { R: 18, I: 19, A: 4, S: 6, E: 5, C: 12 };
    expect(sharedTypes(student, { R: 5, I: 4, A: 1, S: 1, E: 2, C: 3 })).toEqual(['I', 'R', 'C']);
    expect(sharedTypes(student, { R: 1, I: 2, A: 3, S: 5, E: 2, C: 2 })).toEqual([]);
    expect(sharedTypes(null, { R: 1, I: 2, A: 3, S: 5, E: 2, C: 2 })).toEqual([]);
  });
  it('counts every type that shares the third place, and none that is level with the lowest', () => {
    const business = { R: 1, I: 1, A: 1, S: 2, E: 5, C: 4 };
    expect(sharedTypes({ R: 10, I: 20, A: 5, S: 5, E: 10, C: 15 }, business)).toEqual(['C', 'E']);
    expect(sharedTypes({ R: 20, I: 15, A: 15, S: 15, E: 15, C: 15 }, business)).toEqual([]);
    expect(sharedTypes({ R: 10, I: 10, A: 10, S: 10, E: 11, C: 10 }, business)).toEqual(['E']);
  });
});

describe('activity nudges', () => {
  const fields = new Map([['a1', 'computing'], ['a2', 'computing'], ['a3', 'design']]);

  it('raises a field the student enjoyed and lowers one they did not', () => {
    const n = activityNudges([{ activityId: 'a1', rating: 5 }, { activityId: 'a3', rating: 1 }], fields);
    expect(n.get('computing')).toBeCloseTo(0.1);
    expect(n.get('design')).toBeCloseTo(-0.1);
  });

  it('averages several activities in one field, so they never stack', () => {
    const n = activityNudges([{ activityId: 'a1', rating: 5 }, { activityId: 'a2', rating: 3 }], fields);
    expect(n.get('computing')).toBeCloseTo(0.05);
  });

  it('ignores activities it cannot place and neutral ratings', () => {
    const n = activityNudges([{ activityId: 'gone', rating: 5 }, { activityId: 'a3', rating: 3 }], fields);
    expect(n.has('computing')).toBe(false);
    expect(n.get('design')).toBe(0);
  });

  it('keeps the nudged fit between 0 and 1', () => {
    expect(nudgedFit(0.97, 0.1)).toBe(1);
    expect(nudgedFit(0.02, -0.1)).toBe(0);
    expect(nudgedFit(0.5, undefined)).toBe(0.5);
  });
});
