import { z } from 'zod';
import { MalaysianStates } from './entry-routes.js';
import { PerformanceBands } from './performance.js';

/** The student groups the statistics keep apart: each has its own results and its own next step. */
export const StudentGroups = ['f1', 'f2', 'f3', 'f45', 'spm', 'spm_eq', 'stpm', 'stpm_eq', 'none'] as const;
export type StudentGroup = (typeof StudentGroups)[number];

export function studentGroup(level: string | null, formYear: number | null, higherQualification: string | null): StudentGroup {
  switch (level) {
    case 'form1_3':
      return formYear === 1 ? 'f1' : formYear === 2 ? 'f2' : formYear === 3 ? 'f3' : 'none';
    case 'form4_5':
      return 'f45';
    case 'after_spm':
      return 'spm';
    case 'after_certificate':
      return 'spm_eq';
    case 'after_preu':
      return higherQualification === 'stpm' ? 'stpm' : 'stpm_eq';
    default:
      return 'none';
  }
}

/**
 * One student as the statistics see them, from the profile service. No name, school, date of birth or grades: the
 * profile service works the performance group out itself, so the results never leave it.
 */
export const StudentFacts = z.object({
  studentId: z.uuid(),
  group: z.enum(StudentGroups),
  /** The state the student said they live in; optional in the profile. */
  state: z.enum(MalaysianStates).nullable(),
  registeredAt: z.coerce.date(),
  performance: z.enum(PerformanceBands).nullable(),
  /** When results that count (actual or school, never targets) were first confirmed; null without any. */
  resultsAt: z.coerce.date().nullable(),
  testAt: z.coerce.date().nullable(),
  saved: z.array(z.object({ programId: z.uuid(), savedAt: z.coerce.date() })),
  /** The programme chosen as the target in the roadmap. */
  targetProgramId: z.uuid().nullable(),
});
export type StudentFacts = z.infer<typeof StudentFacts>;
