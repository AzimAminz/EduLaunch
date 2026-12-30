import { performanceOf, studentGroup } from '@edulaunch/contracts';

const spm = (...grades: string[]) => performanceOf({ qualification: 'spm', cgpa: null, grades });

describe('performanceOf', () => {
  it('reads subject grades on the scale of their own exam', () => {
    expect(spm('A+', 'A', 'A-')).toBe('excellent');
    expect(spm('A-', 'A-', 'B+')).toBe('good');
    expect(spm('B', 'B', 'B')).toBe('good');
    expect(spm('C+', 'C', 'C')).toBe('moderate');
    expect(spm('D', 'E', 'C')).toBe('guidance');
    expect(performanceOf({ qualification: 'stpm', cgpa: 3.7, grades: ['A', 'A-', 'A'] })).toBe('excellent');
    // B- is still a B in A-Level's neighbour scales, and D is below C everywhere.
    expect(performanceOf({ qualification: 'a_level', cgpa: null, grades: ['A*', 'A', 'A'] })).toBe('excellent');
    expect(performanceOf({ qualification: 'school', cgpa: null, grades: ['C', 'D', 'D'] })).toBe('guidance');
  });

  it('reads a CGPA at its letter floors, for each qualification that has one', () => {
    for (const qualification of ['diploma', 'dvm', 'dkm', 'matriculation', 'foundation', 'certificate', 'svm'] as const) {
      const at = (cgpa: number) => performanceOf({ qualification, cgpa, grades: [] });
      expect([at(3.67), at(3.66), at(2.67), at(2.66), at(2), at(1.99)]).toEqual(['excellent', 'good', 'good', 'moderate', 'moderate', 'guidance']);
      expect(performanceOf({ qualification, cgpa: null, grades: [] })).toBeNull();
    }
  });

  it('gives no group without enough to go on', () => {
    expect(performanceOf({ qualification: 'skm', cgpa: null, grades: [] })).toBeNull();
    expect(spm('A', 'A')).toBeNull();
    expect(spm()).toBeNull();
    expect(spm('A', 'A', 'TP6')).toBeNull();
  });
});

describe('studentGroup', () => {
  it('keeps forms, exams and their equivalents apart', () => {
    expect([1, 2, 3, null].map((f) => studentGroup('form1_3', f, null))).toEqual(['f1', 'f2', 'f3', 'none']);
    expect(studentGroup('form4_5', 5, null)).toBe('f45');
    expect(studentGroup('after_spm', null, null)).toBe('spm');
    expect(studentGroup('after_certificate', null, 'skm')).toBe('spm_eq');
    expect(studentGroup('after_preu', null, 'stpm')).toBe('stpm');
    expect(studentGroup('after_preu', null, 'dvm')).toBe('stpm_eq');
    expect(studentGroup(null, null, null)).toBe('none');
  });
});
