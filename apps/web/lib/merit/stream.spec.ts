import { describe, expect, it } from 'vitest';
import { isPackageSubject, isShortOfStem, startingStream } from './stream';

const graded = (...names: string[]) => names.map((subject) => ({ subject, grade: 'A' }));

describe('startingStream', () => {
  it('follows the subjects, and starts at the first stream until there is an elective', () => {
    expect(startingStream(graded('Bahasa Melayu', 'Sejarah', 'Pendidikan Islam'))).toBe('stem_a');
    expect(startingStream(graded('Fizik', 'Kimia', 'Matematik Tambahan', 'Sains Komputer'))).toBe('stem_b');
    expect(startingStream(graded('Ekonomi'))).toBe('humanities');
  });
});

describe('isShortOfStem', () => {
  it('is true only with some science or technical subjects that do not make a STEM stream', () => {
    expect(isShortOfStem(graded('Fizik', 'Kimia', 'Matematik Tambahan'))).toBe(true);
    expect(isShortOfStem(graded('Sains Komputer', 'Ekonomi'))).toBe(true);
    expect(isShortOfStem(graded('Fizik', 'Kimia', 'Matematik Tambahan', 'Biologi'))).toBe(false);
    expect(isShortOfStem(graded('Ekonomi', 'Prinsip Perakaunan'))).toBe(false);
  });
});

describe('isPackageSubject', () => {
  it('uses the official subject types', () => {
    expect(isPackageSubject('Kimia', 'stem_a')).toBe(true);
    expect(isPackageSubject('Sejarah', 'stem_a')).toBe(false);
    expect(isPackageSubject('Pendidikan Islam', 'stem_a')).toBe(false);
  });
});
