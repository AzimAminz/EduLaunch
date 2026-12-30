import { Controller, Get, Inject } from '@nestjs/common';
import { DRIZZLE, Public, type Database } from '@edulaunch/nest-kit';
import { performanceOf, studentGroup, type RecordQualification, type StudentFacts } from '@edulaunch/contracts';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import * as schema from '../infrastructure/db/schema.js';

const { accounts, academicRecords, recordSubjects, roadmapSteps, savedPrograms, students } = schema;

/** The result that stands for a student now: the one of their level, never an older stage's. */
const currentQualification = (level: string | null, higher: string | null) =>
  level === 'form1_3' || level === 'form4_5' ? 'school' : level === 'after_spm' ? 'spm' : higher;

const byStudent = <T extends { studentId: string }>(rows: T[]) => {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const own = out.get(row.studentId);
    if (own) own.push(row);
    else out.set(row.studentId, [row]);
  }
  return out;
};

@Controller()
export class InsightsController {
  constructor(@Inject(DRIZZLE) private readonly db: Database<typeof schema>) {}

  /**
   * Every active student as anonymous facts for the admin statistics (recommendation service). Internal token only;
   * the gateway does not route it. One query per table, however many students there are.
   */
  @Public()
  @Get('internal/insights/students')
  async facts(): Promise<StudentFacts[]> {
    const [people, records, saves, targets] = await Promise.all([
      this.db
        .select({ id: students.id, level: students.educationLevel, formYear: students.formYear, higher: students.higherQualification, state: students.state, testAt: students.interestTestAt, registeredAt: accounts.createdAt })
        .from(students)
        .innerJoin(accounts, eq(accounts.id, students.accountId))
        .where(and(eq(accounts.role, 'student'), eq(accounts.status, 'active'))),
      this.db
        .select({
          studentId: academicRecords.studentId,
          qualification: academicRecords.qualification,
          examYear: academicRecords.examYear,
          formLevel: academicRecords.formLevel,
          cgpa: academicRecords.cgpa,
          confirmedAt: academicRecords.confirmedAt,
          // Subjects the student typed themselves count too: they are graded on the same scale.
          grades: sql<string[]>`coalesce((select array_agg(${recordSubjects.grade}) from ${recordSubjects} where ${recordSubjects.recordId} = ${academicRecords.id}), '{}')`,
        })
        .from(academicRecords)
        .where(and(eq(academicRecords.recordStatus, 'confirmed'), inArray(academicRecords.recordKind, ['actual', 'school']))),
      this.db.select({ studentId: savedPrograms.studentId, programId: savedPrograms.programId, savedAt: savedPrograms.savedAt }).from(savedPrograms),
      this.db.select({ studentId: roadmapSteps.studentId, programId: roadmapSteps.programId }).from(roadmapSteps).where(and(eq(roadmapSteps.stepType, 'programme'), isNotNull(roadmapSteps.programId))).orderBy(roadmapSteps.stepOrder),
    ]);
    const recordsOf = byStudent(records);
    const savesOf = byStudent(saves);
    const targetOf = new Map(targets.toReversed().map((t) => [t.studentId, t.programId]));

    return people.map((p) => {
      const own = (recordsOf.get(p.id) ?? [])
        .filter((r) => r.qualification === currentQualification(p.level, p.higher))
        .sort((a, b) => (b.formLevel ?? 0) - (a.formLevel ?? 0) || (b.examYear ?? 0) - (a.examYear ?? 0) || (b.confirmedAt?.getTime() ?? 0) - (a.confirmedAt?.getTime() ?? 0))[0];
      return {
        studentId: p.id,
        group: studentGroup(p.level, p.formYear, p.higher),
        state: p.state as StudentFacts['state'],
        registeredAt: p.registeredAt,
        performance: own ? performanceOf({ qualification: own.qualification as RecordQualification, cgpa: own.cgpa === null ? null : Number(own.cgpa), grades: own.grades }) : null,
        resultsAt: own?.confirmedAt ?? null,
        testAt: p.testAt,
        saved: (savesOf.get(p.id) ?? []).map(({ programId, savedAt }) => ({ programId, savedAt })),
        targetProgramId: targetOf.get(p.id) ?? null,
      };
    });
  }
}
