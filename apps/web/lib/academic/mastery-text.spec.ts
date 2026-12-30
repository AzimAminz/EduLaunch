import { describe, expect, it } from 'vitest';
import { withoutGradeWord } from './mastery-text';

describe('withoutGradeWord', () => {
  it('drops the word before a TP only', () => {
    expect(withoutGradeWord('Gred TP3 atau lebih dalam Sains')).toBe('TP3 atau lebih dalam Sains');
    expect(withoutGradeWord('At least grade TP4')).toBe('At least TP4');
    expect(withoutGradeWord('Gred C atau lebih dalam Sains')).toBe('Gred C atau lebih dalam Sains');
  });
});
