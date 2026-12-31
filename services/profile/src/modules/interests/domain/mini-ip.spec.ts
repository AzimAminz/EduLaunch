import { describe, expect, it } from 'vitest';
import { DomainError } from '@edulaunch/ddd';
import { effectiveScores, hollandCode, scoreInterestTest, strongestTypes, RIASEC_TYPES } from './mini-ip.js';

// Five questions per type, as in the Mini-IP.
const questions = RIASEC_TYPES.flatMap((t) => Array.from({ length: 5 }, (_, i) => ({ id: `${t}${i}`, riasecType: t })));
const all = (value: (type: string) => number) => new Map(questions.map((q) => [q.id, value(q.riasecType)]));

describe('scoreInterestTest', () => {
  it('sums the five answers of each type, 0 to 20', () => {
    const scores = scoreInterestTest(questions, all((t) => (t === 'I' ? 4 : t === 'A' ? 3 : 0)));
    expect(scores).toEqual({ R: 0, I: 20, A: 15, S: 0, E: 0, C: 0 });
  });

  it('refuses a test with a question left out', () => {
    const answers = all(() => 2);
    answers.delete('S3');
    expect(() => scoreInterestTest(questions, answers)).toThrow(DomainError);
  });

  it('refuses an answer outside 0–4', () => {
    expect(() => scoreInterestTest(questions, all((t) => (t === 'C' ? 5 : 1)))).toThrow(DomainError);
  });
});

describe('hollandCode', () => {
  it('takes the three highest types', () => {
    expect(hollandCode({ R: 3, I: 18, A: 12, S: 15, E: 4, C: 9 })).toBe('ISA');
  });

  it('keeps tied types in RIASEC order', () => {
    expect(hollandCode({ R: 10, I: 10, A: 10, S: 10, E: 10, C: 10 })).toBe('RIA');
  });
});

describe('strongestTypes', () => {
  it('names the three highest when they are clear, even if two of them are level', () => {
    expect(strongestTypes({ R: 3, I: 18, A: 12, S: 15, E: 4, C: 9 })).toEqual({ clear: ['I', 'S', 'A'], tied: [], flat: false });
    expect(strongestTypes({ R: 3, I: 18, A: 15, S: 15, E: 4, C: 9 })).toEqual({ clear: ['I', 'A', 'S'], tied: [], flat: false });
  });

  it('keeps every type that shares third place', () => {
    expect(strongestTypes({ R: 10, I: 20, A: 5, S: 5, E: 10, C: 15 })).toEqual({ clear: ['I', 'C'], tied: ['R', 'E'], flat: false });
    expect(strongestTypes({ R: 20, I: 15, A: 15, S: 15, E: 15, C: 15 })).toEqual({ clear: ['R'], tied: ['I', 'A', 'S', 'E', 'C'], flat: false });
    expect(strongestTypes({ R: 5, I: 15, A: 15, S: 15, E: 15, C: 5 })).toEqual({ clear: [], tied: ['I', 'A', 'S', 'E'], flat: false });
  });

  it('names none when all six are the same, whatever the score', () => {
    for (const v of [0, 10, 20]) expect(strongestTypes({ R: v, I: v, A: v, S: v, E: v, C: v })).toEqual({ clear: [], tied: [], flat: true });
  });
});

describe('effectiveScores', () => {
  const same = { R: 10, I: 10, A: 10, S: 10, E: 10, C: 10 };
  it('says nothing about a student whose scores are all the same, until they choose', () => {
    expect(effectiveScores(same, null)).toBeNull();
    expect(effectiveScores(same, [])).toBeNull();
    expect(effectiveScores(same, ['S', 'A'])).toEqual({ R: 10, I: 10, A: 11, S: 11, E: 10, C: 10 });
    expect(same.S).toBe(10);
  });

  it('leaves any other result as it is', () => {
    const scores = { R: 10, I: 20, A: 5, S: 5, E: 10, C: 15 };
    expect(effectiveScores(scores, ['A'])).toBe(scores);
  });
});
