import { describe, expect, it } from 'vitest';
import { bestStream, isPackageSubject } from './stream';

const graded = (...names: string[]) => names.map((subject) => ({ subject, grade: 'A' }));

describe('bestStream', () => {
  it('follows the subjects, and starts at the first stream when only universal ones are there', () => {
    expect(bestStream(graded('Bahasa Melayu', 'Sejarah'))).toBe('stem_a');
    expect(bestStream(graded('Bahasa Melayu', 'Fizik', 'Kimia'))).toBe('stem_a');
    // Counted as STEM C the technical subject fills the package alone, and Physics still counts as an additional one.
    expect(bestStream(graded('Bahasa Melayu', 'Fizik', 'Sains Komputer'))).toBe('stem_c');
  });
});

describe('isPackageSubject', () => {
  it('uses the official subject types', () => {
    expect(isPackageSubject('Kimia', 'stem_a')).toBe(true);
    expect(isPackageSubject('Sejarah', 'stem_a')).toBe(false);
    expect(isPackageSubject('Pendidikan Islam', 'stem_a')).toBe(false);
  });
});
