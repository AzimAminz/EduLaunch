import { GradeScales, hasCgpa, type Qualification, type RecordQualification } from './grade-scales.js';

/**
 * A student's results in four groups, for the admin statistics. No new marks are set here: a group is a letter family
 * of the exam's own scale (the A grades, the B grades, up to a C, below a C), and the student's group is where the
 * average of their grades falls. For results with a CGPA it is the grade point of the family's lowest letter on the
 * 4.00 scale (A- 3.67, B- 2.67, C 2.00; 2.00 is also the least a degree accepts).
 * SKM has neither grades nor a CGPA, and target grades are not results: both have no group.
 */
export const PerformanceBands = ['excellent', 'good', 'moderate', 'guidance'] as const;
export type PerformanceBand = (typeof PerformanceBands)[number];

export const CGPA_FLOORS = { excellent: 3.67, good: 2.67, moderate: 2 } as const;
/** Fewer graded subjects than this say too little about a student. */
export const MIN_GRADED_SUBJECTS = 3;

const pick = (value: number, reaches: (value: number, band: 'excellent' | 'good' | 'moderate') => boolean): PerformanceBand =>
  (['excellent', 'good', 'moderate'] as const).find((band) => reaches(value, band)) ?? 'guidance';

export function performanceOf(result: { qualification: RecordQualification; cgpa: number | null; grades: string[] }): PerformanceBand | null {
  if (hasCgpa(result.qualification)) return result.cgpa === null ? null : pick(result.cgpa, (v, band) => v >= CGPA_FLOORS[band]);
  const scale = GradeScales[result.qualification as Qualification] as readonly string[] | undefined;
  if (!scale) return null;
  const ranks = result.grades.map((g) => scale.indexOf(g.trim().toUpperCase())).filter((r) => r >= 0);
  if (ranks.length < MIN_GRADED_SUBJECTS) return null;
  const lowest = (letter: string) => scale.findLastIndex((g) => g.startsWith(letter));
  const floors = { excellent: lowest('A'), good: lowest('B'), moderate: scale.indexOf('C') };
  return pick(ranks.reduce((a, b) => a + b, 0) / ranks.length, (v, band) => v <= floors[band]);
}
