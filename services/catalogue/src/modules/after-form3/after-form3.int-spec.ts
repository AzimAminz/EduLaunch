import { connectTestDatabase } from '@edulaunch/nest-kit/testing';
import { eq } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';
import type { KvSnapshot } from '../../seed/form4/kv-snapshot.js';
import { AfterForm3, type KvPortal } from './after-form3.module.js';

const { db, close } = connectTestDatabase(schema);
type Db = typeof db;
const readings = schema.afterForm3Readings;
afterAll(close);

/** Everything happens in a transaction that is undone, so the readings and drafts in this database stay as they are. */
async function undone(work: (tx: Db) => Promise<void>) {
  const undo = new Error('undo');
  await db
    .transaction(async (tx) => {
      await tx.delete(readings);
      await work(tx as unknown as Db);
      throw undo;
    })
    .catch((e: unknown) => {
      if (e !== undo) throw e;
    });
}

const portal = (answer: (before: KvSnapshot) => KvSnapshot | null) => ({ collect: async (before: KvSnapshot) => answer(before) }) as unknown as KvPortal;
const july = new Date('2027-07-02T04:00:00Z');
/** Next year's portal: one course gone, the year in the conditions moved. */
const nextYear = (b: KvSnapshot): KvSnapshot => ({
  ...b,
  session: '2028',
  collectedAt: '2027-07-02T04:00:00.000Z',
  conditions: b.conditions.replaceAll('2026', '2027'),
  colleges: b.colleges.map((c) => ({ ...c, courses: c.courses.filter((x) => x !== '2008') })),
});

describe('AfterForm3 (integration)', () => {
  it('reads the new session by itself in July, waits for an admin, then makes the drafts', async () => {
    await undone(async (tx) => {
      const data = new AfterForm3(tx, portal(nextYear));
      expect((await data.status(new Date('2026-12-30T04:00:00Z'))).kv).toMatchObject({ session: '2027', due: false, changes: null, last: null });
      expect(await data.readWhenDue(new Date('2026-12-30T04:00:00Z'))).toBe(false);
      expect((await data.status(july)).kv).toMatchObject({ due: true, expectedSession: '2028' });

      expect(await data.readWhenDue(july)).toBe(true);
      const { kv } = await data.status(july);
      expect(kv).toMatchObject({ session: '2028', due: false, conditionsKnown: true, last: { status: 'done' } });
      expect(kv.changes!.goneOffers).toHaveLength(57);
      expect(await data.readWhenDue(july)).toBe(false);

      const report = await data.load('kv');
      expect(report.withoutRequirement).toBe(0);
      expect((await data.status(july)).kv).toMatchObject({ session: '2028', changes: null });
      const again = await data.load('kv');
      expect([again.newProgrammes, again.updatedDrafts, again.proposedChanges]).toEqual([[], [], []]);
    });
  });

  it('keeps the data it has when the session is not open or the portal fails, and never reads twice at once', async () => {
    await undone(async (tx) => {
      const closed = new AfterForm3(tx, portal(() => null));
      expect(await closed.readWhenDue(july)).toBe(true);
      expect((await closed.status(july)).kv).toMatchObject({ session: '2027', due: true, last: { status: 'not_open' } });

      await tx.delete(readings);
      const broken = new AfterForm3(tx, portal(() => { throw new Error('503'); }));
      await broken.readWhenDue(july);
      expect((await broken.status(july)).kv).toMatchObject({ session: '2027', changes: null, last: { status: 'failed', error: '503' } });

      await tx.insert(readings).values({ source: 'kv', status: 'running' });
      await expect(broken.start()).rejects.toMatchObject({ code: 'run_in_progress' });
      await broken.clearStopped();
      expect(await tx.select().from(readings).where(eq(readings.status, 'running'))).toEqual([]);
    });
  });

  it('remembers that an admin checked the school packages, and loads them without calling the KV courses gone', async () => {
    await undone(async (tx) => {
      const data = new AfterForm3(tx, portal(() => null));
      // A year ahead of the clock, so the check made now is an old one there.
      expect((await data.status(new Date(Date.now() + 366 * 86_400_000))).kpm.due).toBe(true);
      await data.packagesChecked();
      expect((await data.status()).kpm).toMatchObject({ due: false });
      expect((await data.load('kpm')).noLongerListed).toEqual([]);
    });
  });
});
