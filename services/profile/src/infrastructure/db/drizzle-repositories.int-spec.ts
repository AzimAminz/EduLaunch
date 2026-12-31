import { randomUUID } from 'node:crypto';
import { connectTestDatabase } from '@edulaunch/nest-kit/testing';
import { eq, inArray } from 'drizzle-orm';
import * as schema from './schema.js';
import { DrizzleAcademicRecordRepository, DrizzleStudentRepository } from './drizzle-repositories.js';
import { Student } from '../../modules/students/domain/student.js';
import { AcademicRecord } from '../../modules/academic-records/domain/academic-record.js';

const { db, close } = connectTestDatabase(schema);
const students = new DrizzleStudentRepository(db);
const records = new DrizzleAcademicRecordRepository(db);

const accounts: string[] = [];
const subject = { math: randomUUID(), bm: randomUUID(), moral: randomUUID() };

async function newStudent(): Promise<Student> {
  const accountId = randomUUID();
  accounts.push(accountId);
  const s = Student.register(randomUUID(), accountId, 'Ujian Integrasi');
  await students.save(s);
  return s;
}

afterAll(async () => {
  // Deleting the account cascades to the student and everything they own.
  if (accounts.length) await db.delete(schema.accounts).where(inArray(schema.accounts.id, accounts));
  await close();
});

describe('DrizzleStudentRepository (integration)', () => {
  it('keeps the qualification chosen after pre-university', async () => {
    const s = await newStudent();
    s.setEducationLevel('after_preu', null, 'matriculation');
    await students.save(s);
    expect((await students.findById(s.id))?.higherQualification).toBe('matriculation');
  });

  it('creates the account on first save and finds the student by account', async () => {
    const s = await newStudent();
    const found = await students.findByAccountId(s.accountId);
    expect(found?.id).toBe(s.id);
    expect(found?.toSnapshot().fullName).toBe('Ujian Integrasi');
  });

  it('updates the education level on a later save', async () => {
    const s = await newStudent();
    s.setEducationLevel('form4_5', 5);
    await students.save(s);
    const found = (await students.findById(s.id))!.toSnapshot();
    expect([found.educationLevel, found.formYear]).toEqual(['form4_5', 5]);
  });

  it('returns the interest result kept on the student', async () => {
    const s = await newStudent();
    expect(await students.latestRiasec(s.id)).toBeNull();

    const scores = { R: 3, I: 5, A: 1, S: 2, E: 1, C: 2 };
    await db.update(schema.students).set({ riasecScores: scores, interestTestAt: new Date('2026-06-01') }).where(eq(schema.students.id, s.id));
    expect(await students.latestRiasec(s.id)).toEqual(scores);
  });

  it('gives no interests when all six scores are the same, until the student chooses', async () => {
    const s = await newStudent();
    const same = { R: 10, I: 10, A: 10, S: 10, E: 10, C: 10 };
    await db.update(schema.students).set({ riasecScores: same }).where(eq(schema.students.id, s.id));
    expect(await students.latestRiasec(s.id)).toBeNull();
    await db.update(schema.students).set({ interestPicks: ['S'] }).where(eq(schema.students.id, s.id));
    expect(await students.latestRiasec(s.id)).toEqual({ ...same, S: 11 });
  });
});

describe('DrizzleAcademicRecordRepository (integration)', () => {
  it('saves subjects and replaces them when a subject is removed', async () => {
    const s = await newStudent();
    const r = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'spm', kind: 'actual', examYear: 2026 });
    r.setGrade(subject.math, 'A');
    r.setGrade(subject.moral, 'B');
    await records.save(r);

    r.removeSubject(subject.moral);
    r.setGrade(subject.bm, 'A+', 0.92);
    await records.save(r);

    const found = (await records.findById(r.id))!.toSnapshot();
    const bySubject = [...found.subjects].sort((a, b) => a.subjectId.localeCompare(b.subjectId));
    const expected = [
      { subjectId: subject.math, grade: 'A', customName: null, masteryLevel: null, ocrConfidence: null },
      { subjectId: subject.bm, grade: 'A+', customName: null, masteryLevel: null, ocrConfidence: 0.92 },
    ].sort((a, b) => a.subjectId.localeCompare(b.subjectId));
    expect(bySubject).toEqual(expected);
  });

  it('finds the latest confirmed record and ignores drafts', async () => {
    const s = await newStudent();
    const older = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'spm', kind: 'target', examYear: 2026 });
    older.setGrade(subject.math, 'B');
    older.confirm();
    await records.save(older);

    await new Promise((r) => setTimeout(r, 10));
    const newer = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'spm', kind: 'actual', examYear: 2026 });
    newer.setGrade(subject.math, 'A');
    newer.confirm();
    await records.save(newer);

    const draft = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'spm', kind: 'actual', examYear: 2026 });
    draft.setGrade(subject.math, 'A+');
    await records.save(draft);

    expect((await records.findLatestConfirmed(s.id))?.id).toBe(newer.id);
  });

  it('finds the current record of one kind only', async () => {
    const s = await newStudent();
    expect(await records.findCurrent(s.id, 'spm', 'target')).toBeNull();

    const target = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'spm', kind: 'target', examYear: 2026 });
    target.replaceSubjects([{ subjectId: subject.bm, grade: 'A' }]);
    await records.save(target);
    const school = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'school', kind: 'school', examYear: 2025 });
    school.replaceSubjects([{ subjectId: subject.math, grade: 'B' }]);
    await records.save(school);

    expect((await records.findCurrent(s.id, 'spm', 'target', 2026))?.id).toBe(target.id);
    expect((await records.findCurrent(s.id, 'school', 'school', 2025))?.subjects).toEqual([{ subjectId: subject.math, grade: 'B', customName: null, masteryLevel: null, ocrConfidence: null }]);
    expect(await records.findCurrent(s.id, 'spm', 'actual')).toBeNull();
  });

  it('keeps school results per year, and lists the whole history newest first', async () => {
    const s = await newStudent();
    for (const year of [2024, 2025]) {
      const r = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'school', kind: 'school', examYear: year });
      r.replaceSubjects([{ subjectId: subject.math, grade: year === 2024 ? 'C' : 'A' }]);
      await records.save(r);
    }
    const spmTarget = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'spm', kind: 'target', examYear: 2027 });
    spmTarget.replaceSubjects([{ subjectId: subject.bm, grade: 'A' }]);
    await records.save(spmTarget);

    expect((await records.findCurrent(s.id, 'school', 'school', 2024))?.subjects[0]?.grade).toBe('C');
    expect((await records.findCurrent(s.id, 'school', 'school', 2025))?.subjects[0]?.grade).toBe('A');
    expect(await records.findCurrent(s.id, 'school', 'school', 2023)).toBeNull();
    expect((await records.listByStudent(s.id)).map((r) => r.toSnapshot().examYear)).toEqual([2027, 2025, 2024]);
  });

  it('stores diploma results: CGPA, MUET, field and programme name', async () => {
    const s = await newStudent();
    const field = randomUUID();
    const r = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'diploma', kind: 'actual', examYear: 2026 });
    r.setResultDetails({ cgpa: 3.42, muetBand: 3.5, fieldId: field, programmeName: 'Diploma Sains Komputer' });
    r.confirm();
    await records.save(r);
    expect((await records.findCurrent(s.id, 'diploma', 'actual'))?.toSnapshot()).toMatchObject({ cgpa: 3.42, muetBand: 3.5, fieldId: field, programmeName: 'Diploma Sains Komputer', status: 'confirmed' });
  });

  it('deletes chosen records with their subjects, and nothing else', async () => {
    const s = await newStudent();
    const keep = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'spm', kind: 'actual', examYear: 2025 });
    keep.replaceSubjects([{ subjectId: subject.bm, grade: 'A' }]);
    const drop = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'foundation', kind: 'actual', examYear: 2026 });
    drop.setResultDetails({ cgpa: 3, muetBand: null, fieldId: null, programmeName: null });
    await records.save(keep);
    await records.save(drop);
    await records.deleteMany([drop.id]);
    expect((await records.listByStudent(s.id)).map((r) => r.id)).toEqual([keep.id]);
    await records.deleteMany([]);
  });

  it('stores the name of a subject that is not in the catalogue', async () => {
    const s = await newStudent();
    const custom = randomUUID();
    const r = AcademicRecord.start(randomUUID(), { studentId: s.id, qualification: 'spm', kind: 'actual', examYear: 2026 });
    r.replaceSubjects([{ subjectId: custom, grade: 'A', customName: 'Tasawwuf' }]);
    await records.save(r);
    expect((await records.findById(r.id))?.subjects).toEqual([{ subjectId: custom, grade: 'A', customName: 'Tasawwuf', masteryLevel: null, ocrConfidence: null }]);
  });
});
