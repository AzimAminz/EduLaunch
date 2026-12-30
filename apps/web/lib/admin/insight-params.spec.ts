import { describe, expect, it } from 'vitest';
import { apiQuery, readFilters, withFilters } from './insight-params';

const NOW = Date.parse('2026-12-29T17:00:00Z'); // already 30 December in Malaysia

describe('insight filters', () => {
  it('keeps known values only', () => {
    expect(readFilters({ kumpulan: ['stpm', 'spm'], negeri: 'Johor', julat: '30', tab: 'x' })).toEqual({ kumpulan: 'stpm', negeri: 'Johor', julat: '30' });
    expect(readFilters({ kumpulan: 'none', negeri: 'Atlantis', julat: '1' })).toEqual({});
  });

  it('turns them into the service\'s, on Malaysian dates', () => {
    expect(apiQuery({}, NOW)).toBe('');
    expect(apiQuery({ kumpulan: 'spm', negeri: 'Pulau Pinang', julat: '30' }, NOW)).toBe('?group=spm&state=Pulau+Pinang&from=2026-12-01');
    expect(apiQuery({ julat: 'tahun' }, NOW)).toBe('?from=2026-01-01');
    expect(withFilters('/s', { negeri: 'Johor', kumpulan: undefined })).toBe('/s?negeri=Johor');
  });
});
