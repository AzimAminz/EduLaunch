import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE, type Database } from '@edulaunch/nest-kit';
import type { HigherQualification, RecordQualification } from '@edulaunch/contracts';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import * as schema from './schema.js';
import { effectiveScores } from '../../modules/interests/domain/mini-ip.js';
import { Student } from '../../modules/students/domain/student.js';
import { StudentRepository } from '../../modules/students/domain/student.repository.js';
import { AcademicRecord, type RecordKind } from '../../modules/academic-records/domain/academic-record.js';
import { AcademicRecordRepository } from '../../modules/academic-records/domain/academic-record.repository.js';

const { accounts, students, academicRecords, recordSubjects } = schema;
const num = (v: string | null) => (v === null ? null : Number(v));

@Injectable()
export class DrizzleStudentRepository extends StudentRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database<typeof schema>) {
    super();
  }

  async findById(id: string) {
    return this.findOne(eq(students.id, id));
  }

  async findByAccountId(accountId: string) {
    return this.findOne(eq(students.accountId, accountId));
  }

  async save(student: Student): Promise<void> {
    const s = student.toSnapshot();
    await this.db.transaction(async (tx) => {
      await tx.insert(accounts).values({ id: s.accountId, fullName: s.fullName }).onConflictDoNothing();
      const values = {
        id: s.id,
        accountId: s.accountId,
        educationLevel: s.educationLevel,
        formYear: s.formYear,
        higherQualification: s.higherQualification,
        streamProgramId: s.streamProgramId,
        parentConsentAt: s.parentConsentAt,
      };
      await tx.insert(students).values(values).onConflictDoUpdate({ target: students.id, set: values });
    });
  }

  async latestRiasec(studentId: string) {
    const [row] = await this.db.select({ scores: students.riasecScores, picks: students.interestPicks }).from(students).where(eq(students.id, studentId)).limit(1);
    return row?.scores ? effectiveScores(row.scores, row.picks) : null;
  }

  async activityRatings(studentId: string) {
    const t = schema.activityAttempts;
    const rows = await this.db
      .select({ activityId: t.activityId, rating: t.enjoymentRating })
      .from(t)
      .where(and(eq(t.studentId, studentId), sql`${t.enjoymentRating} is not null`));
    return rows.map((r) => ({ activityId: r.activityId, rating: r.rating! }));
  }

  private async findOne(where: ReturnType<typeof eq>): Promise<Student | null> {
    const [row] = await this.db
      .select({ s: students, fullName: accounts.fullName })
      .from(students)
      .innerJoin(accounts, eq(accounts.id, students.accountId))
      .where(where)
      .limit(1);
    if (!row) return null;
    return Student.restore(row.s.id, {
      accountId: row.s.accountId,
      fullName: row.fullName,
      // Students saved before the levels were merged: 'after_diploma' is now 'after_preu' with a diploma.
      educationLevel: row.s.educationLevel === 'after_diploma' ? 'after_preu' : row.s.educationLevel,
      formYear: row.s.formYear,
      higherQualification: (row.s.higherQualification ?? (row.s.educationLevel === 'after_diploma' ? 'diploma' : null)) as HigherQualification | null,
      streamProgramId: row.s.streamProgramId,
      parentConsentAt: row.s.parentConsentAt,
    });
  }
}

@Injectable()
export class DrizzleAcademicRecordRepository extends AcademicRecordRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database<typeof schema>) {
    super();
  }

  async findById(id: string) {
    const [row] = await this.db.select().from(academicRecords).where(eq(academicRecords.id, id)).limit(1);
    return row ? this.toDomain(row) : null;
  }

  async findLatestConfirmed(studentId: string) {
    const [row] = await this.db
      .select()
      .from(academicRecords)
      .where(and(eq(academicRecords.studentId, studentId), eq(academicRecords.recordStatus, 'confirmed')))
      .orderBy(desc(academicRecords.confirmedAt))
      .limit(1);
    return row ? this.toDomain(row) : null;
  }

  async findCurrent(studentId: string, qualification: RecordQualification, kind: RecordKind, examYear: number | null = null) {
    const conditions = [eq(academicRecords.studentId, studentId), eq(academicRecords.qualification, qualification), eq(academicRecords.recordKind, kind)];
    // School results and Form 4–5 grades are kept per year (one record per form).
    if (kind === 'school' || kind === 'target') conditions.push(examYear === null ? isNull(academicRecords.examYear) : eq(academicRecords.examYear, examYear));
    const [row] = await this.db
      .select()
      .from(academicRecords)
      .where(and(...conditions))
      .orderBy(sql`${academicRecords.confirmedAt} desc nulls first`, academicRecords.id)
      .limit(1);
    return row ? this.toDomain(row) : null;
  }

  async listByStudent(studentId: string) {
    const rows = await this.db
      .select()
      .from(academicRecords)
      .where(eq(academicRecords.studentId, studentId))
      .orderBy(sql`${academicRecords.examYear} desc nulls last`, academicRecords.recordKind, academicRecords.id);
    return Promise.all(rows.map((row) => this.toDomain(row)));
  }

  async deleteMany(ids: string[]): Promise<void> {
    if (ids.length) await this.db.delete(academicRecords).where(inArray(academicRecords.id, ids));
  }

  async save(record: AcademicRecord): Promise<void> {
    const s = record.toSnapshot();
    await this.db.transaction(async (tx) => {
      const values = {
        id: s.id,
        studentId: s.studentId,
        qualification: s.qualification,
        recordKind: s.kind,
        examYear: s.examYear,
        formLevel: s.formLevel,
        cgpa: s.cgpa === null ? null : String(s.cgpa),
        muetBand: s.muetBand === null ? null : String(s.muetBand),
        fieldId: s.fieldId,
        customFieldName: s.customFieldName,
        necCode: s.necCode,
        programmeName: s.programmeName,
        qualificationLevel: s.qualificationLevel,
        stream: s.stream,
        semesterGpas: s.semesterGpas,
        recordStatus: s.status,
        confirmedAt: s.confirmedAt,
      };
      await tx.insert(academicRecords).values(values).onConflictDoUpdate({ target: academicRecords.id, set: values });
      await tx.delete(recordSubjects).where(eq(recordSubjects.recordId, s.id));
      if (s.subjects.length) {
        await tx.insert(recordSubjects).values(
          s.subjects.map((x) => ({ recordId: s.id, subjectId: x.subjectId, grade: x.grade, customName: x.customName, ocrConfidence: x.ocrConfidence === null ? null : String(x.ocrConfidence), masteryLevel: x.masteryLevel })),
        );
      }
    });
  }

  private async toDomain(row: typeof academicRecords.$inferSelect): Promise<AcademicRecord> {
    const subjects = await this.db.select().from(recordSubjects).where(eq(recordSubjects.recordId, row.id));
    return AcademicRecord.restore(row.id, {
      studentId: row.studentId,
      qualification: row.qualification as RecordQualification,
      kind: row.recordKind as RecordKind,
      examYear: row.examYear,
      formLevel: row.formLevel,
      cgpa: num(row.cgpa),
      muetBand: num(row.muetBand),
      fieldId: row.fieldId,
      customFieldName: row.customFieldName,
      necCode: row.necCode,
      programmeName: row.programmeName,
      qualificationLevel: row.qualificationLevel,
      stream: row.stream,
      semesterGpas: row.semesterGpas ?? null,
      subjects: subjects.map((x) => ({ subjectId: x.subjectId, grade: x.grade, customName: x.customName, ocrConfidence: num(x.ocrConfidence), masteryLevel: x.masteryLevel })),
      status: row.recordStatus,
      confirmedAt: row.confirmedAt,
    });
  }
}
