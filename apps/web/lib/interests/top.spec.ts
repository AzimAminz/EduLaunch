import { describe, expect, it } from 'vitest';
import { listNames, shortTypes, topTypes } from './top';

const none = { clear: [], tied: [], flat: false, picks: [] };

describe('topTypes', () => {
  it('shows the clear types first, then all that are tied', () => {
    expect(topTypes({ ...none, clear: ['I', 'C'], tied: ['R', 'E'] })).toEqual(['I', 'C', 'R', 'E']);
  });
  it('shows only what the student chose when all six are the same', () => {
    expect(topTypes({ ...none, flat: true })).toEqual([]);
    expect(topTypes({ ...none, flat: true, picks: ['S', 'A'] })).toEqual(['S', 'A']);
  });
});

describe('shortTypes', () => {
  it('leaves out a long tie behind a clear type', () => {
    expect(shortTypes({ ...none, clear: ['R'], tied: ['I', 'A', 'S', 'E', 'C'] })).toEqual(['R']);
    expect(shortTypes({ ...none, clear: ['I', 'C'], tied: ['R', 'E'] })).toEqual(['I', 'C', 'R', 'E']);
    expect(shortTypes({ ...none, tied: ['R', 'I', 'A', 'S', 'E'] })).toHaveLength(5);
  });
});

it('joins names the way each language does', () => {
  expect(listNames(['A', 'B', 'C'], 'ms')).toBe('A, B dan C');
  expect(listNames(['A', 'B', 'C'], 'en')).toBe('A, B and C');
});
