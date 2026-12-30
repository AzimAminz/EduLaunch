import { randomUUID } from 'node:crypto';
import { connectTestDatabase } from '@edulaunch/nest-kit/testing';
import { eq, inArray } from 'drizzle-orm';
import * as schema from '../../../infrastructure/db/schema.js';
import type { StudentOutlook } from '../domain/outlook.js';
import type { RecommendationItem } from '../domain/recommendation-list.js';
import { SCORING_VERSION, STALE_VERSION } from '../domain/recommendation-list.js';
import { DrizzleRecommendationStore } from './drizzle-recommendation.store.js';

const { db, close } = connectTestDatabase(schema);
const store = new DrizzleRecommendationStore(db);
const studentsUsed: string[] = [];

const item = (over: Partial<RecommendationItem> = {}): RecommendationItem => ({
  programId: randomUUID(),
  programName: 'Diploma Sains Komputer',
  eligibility: 'eligible',
  score: 70,
  offerChance: 'no_data',
  offerMargin: null,
  isTopMatch: false,
  isTargetBased: false,
  reasons: ['Mathematics A — minimum B'],
  missing: [],
  details: {
    institutionId: null,
    studyLevel: 'diploma',
    durationSemesters: 6,
    entryRoute: 'spm',
    entryRoutes: ['spm'],
    averageMerit: { intakeYear: 2026, value: 84.5 },
    interest: { fit: 0.81, level: 'high', sharedTypes: ['I', 'C'], fieldId: null },
    continuity: { score: 0.85, level: 'high', fieldMatch: 'same', textSimilarity: 0.6, qualification: 'diploma', name: 'Diploma Sains Komputer' },
    met: [{ type: 'min_grade', subjectId: null, required: 'B', actual: 'A', passed: true }],
    unmet: [],
    toConfirm: [],
  },
  ...over,
});

const outlook: StudentOutlook = { fields: [], levels: [], missed: 0, blockers: [], isTargetBased: false };

const newStudent = () => {
  const id = randomUUID();
  studentsUsed.push(id);
  return id;
};

afterAll(async () => {
  await db.delete(schema.recommendations).where(inArray(schema.recommendations.studentId, studentsUsed));
  await db.delete(schema.studentOutlooks).where(inArray(schema.studentOutlooks.studentId, studentsUsed));
  await close();
});

describe('DrizzleRecommendationStore (integration)', () => {
  it('lists the top match first, then by score, with numbers and lists intact', async () => {
    const studentId = newStudent();
    const top = item({ score: 81, isTopMatch: true, offerChance: 'high', offerMargin: 3.5 });
    const second = item({ score: 90 });
    const third = item({ score: 40, eligibility: 'almost', missing: ['Physics needs C (you have D)'] });
    await store.replaceFor(studentId, [third, second, top], outlook);

    const list = await store.listFor(studentId);
    expect(list.map((i) => i.programId)).toEqual([top.programId, second.programId, third.programId]);
    expect(list[0]).toEqual(top);
    expect(list[2]?.missing).toEqual(['Physics needs C (you have D)']);
  });

  it('keeps eligibility before score, and the card details as stored', async () => {
    const studentId = newStudent();
    const notYet = item({ score: 99, eligibility: 'not_yet', details: { ...item().details, unmet: [[{ type: 'min_cgpa', subjectId: null, required: 3, actual: 2.5, passed: false }]] } });
    const eligible = item({ score: 20 });
    await store.replaceFor(studentId, [notYet, eligible], outlook);

    const list = await store.listFor(studentId);
    expect(list.map((i) => i.programId)).toEqual([eligible.programId, notYet.programId]);
    expect(list[1]?.details).toEqual(notYet.details);
    const status = await store.status(studentId);
    expect(status?.generatedAt).toBeInstanceOf(Date);
    expect(status?.scoringVersion).toBe(SCORING_VERSION);
    expect(await store.status(newStudent())).toBeNull();
  });

  it('replaces the whole list for a student, and leaves other students alone', async () => {
    const a = newStudent();
    const b = newStudent();
    await store.replaceFor(a, [item(), item()], outlook);
    await store.replaceFor(b, [item()], outlook);
    await store.replaceFor(a, [item({ score: 55 })], outlook);

    expect(await store.listFor(a)).toHaveLength(1);
    expect(await store.listFor(b)).toHaveLength(1);
  });

  it('clears a list when given no items', async () => {
    const s = newStudent();
    await store.replaceFor(s, [item()], outlook);
    await store.replaceFor(s, [], outlook);
    expect(await store.listFor(s)).toEqual([]);
  });

  it('marks every list out of date, until it is worked out again', async () => {
    // Rolled back at the end: this touches every student's list in the database.
    const undo = new Error('undo');
    await db
      .transaction(async (tx) => {
        const inside = new DrizzleRecommendationStore(tx as unknown as typeof db);
        const [a, b] = [newStudent(), newStudent()];
        await inside.replaceFor(a, [item()], outlook);
        await inside.replaceFor(b, [item()], outlook);
        await inside.markAllStale();
        expect((await inside.status(a))?.scoringVersion).toBe(STALE_VERSION);
        expect((await inside.status(b))?.scoringVersion).toBe(STALE_VERSION);
        await inside.replaceFor(a, [item()], outlook);
        expect((await inside.status(a))?.scoringVersion).toBe(SCORING_VERSION);
        throw undo;
      })
      .catch((err: unknown) => {
        if (err !== undo) throw err;
      });
  });

  it('keeps the outlook beside the list, with the day of the first one, and forgets both', async () => {
    const s = newStudent();
    const kept = async () => (await db.select().from(schema.studentOutlooks).where(eq(schema.studentOutlooks.studentId, s)))[0];
    await store.replaceFor(s, [item()], outlook);
    const first = await kept();
    await store.replaceFor(s, [], { ...outlook, isTargetBased: true });
    const second = await kept();
    expect(second?.outlook.isTargetBased).toBe(true);
    expect(second?.scoringVersion).toBe(SCORING_VERSION);
    expect(second?.firstGeneratedAt).toEqual(first?.firstGeneratedAt);
    await store.forget(s);
    expect(await kept()).toBeUndefined();
  });

  it('takes two replacements of the same list at once', async () => {
    const s = newStudent();
    const same = item();
    await Promise.all([store.replaceFor(s, [same], outlook), store.replaceFor(s, [same], outlook), store.replaceFor(s, [same], outlook)]);
    expect(await store.listFor(s)).toHaveLength(1);
  });
});
