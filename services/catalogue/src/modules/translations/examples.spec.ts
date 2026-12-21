import { describe, expect, it } from 'vitest';
import { nearestPairs } from './examples.js';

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
