import { describe, expect, it } from 'vitest';
import { byLine, nearestPairs } from './examples.js';

const pairs = [
  { ms: 'Jurutera Mekanikal', en: 'Mechanical Engineer' },
  { ms: 'Jurutera Awam', en: 'Civil Engineer' },
  { ms: 'Pegawai Farmasi', en: 'Pharmacy Officer' },
];

describe('nearestPairs', () => {
  it('gives the closest pairs, the best last, from either language', () => {
    expect(nearestPairs('Jurutera Mekanikal Kanan', 'ms', pairs).map((p) => p.en)).toEqual(['Civil Engineer', 'Mechanical Engineer']);
    expect(nearestPairs('Senior pharmacy officer', 'en', pairs).map((p) => p.ms)).toEqual(['Pegawai Farmasi']);
  });
  it('gives none when nothing is alike', () => {
    expect(nearestPairs('Arkitek', 'ms', pairs)).toEqual([]);
    expect(nearestPairs('3D', 'ms', pairs)).toEqual([]);
  });
});

describe('byLine', () => {
  it('gives the lines of a long note, without the ones that read the same or do not match up', () => {
    expect(byLine([
      pairs[0]!,
      { ms: 'Bidang ditawarkan:\n\nUniversiti Malaya (UM)\nAwam', en: 'Fields offered:\n\nUniversiti Malaya (UM)\nCivil' },
      { ms: 'Satu\nDua', en: 'One and two' },
    ])).toEqual([pairs[0], { ms: 'Bidang ditawarkan:', en: 'Fields offered:' }, { ms: 'Awam', en: 'Civil' }]);
  });
});
