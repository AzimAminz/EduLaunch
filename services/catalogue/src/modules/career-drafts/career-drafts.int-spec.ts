import { randomUUID } from 'node:crypto';
import { connectTestDatabase } from '@edulaunch/nest-kit/testing';
import { eq } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';
import { CareerDrafts, type DraftEmbedder } from './career-drafts.module.js';

const { db, close } = connectTestDatabase(schema);
const drafts = new CareerDrafts(db, {} as DraftEmbedder);
const caller = { userId: randomUUID(), role: 'admin' } as Parameters<CareerDrafts['choose']>[0];
// Not a real field of study, so nothing in the catalogue is touched.
const nec = '9998';
let codes: string[] = [];

beforeAll(async () => {
  codes = (await db.select({ code: schema.mascoOccupations.code }).from(schema.mascoOccupations).limit(3)).map((o) => o.code);
  if (codes.length) await db.insert(schema.careerDrafts).values(codes.map((occupationCode) => ({ necCode: nec, occupationCode, score: 0.8 })));
});

afterAll(async () => {
  await db.delete(schema.careerDrafts).where(eq(schema.careerDrafts.necCode, nec));
  await close();
});

const statuses = async () =>
  Object.fromEntries((await db.select().from(schema.careerDrafts).where(eq(schema.careerDrafts.necCode, nec))).map((d) => [d.occupationCode, d.status]));

describe('CareerDrafts.choose (integration)', () => {
  it('shows the chosen ones, keeps the others as proposals, and choosing none decides the field too', async (ctx) => {
    if (codes.length < 3) return ctx.skip(); // MASCO is not loaded in this database
    const [a, b, c] = codes as [string, string, string];
    await drafts.choose(caller, nec, [a, b]);
    expect(await statuses()).toEqual({ [a]: 'approved', [b]: 'approved', [c]: 'pending' });
    await drafts.choose(caller, nec, [b]);
    expect(await statuses()).toEqual({ [a]: 'pending', [b]: 'approved', [c]: 'pending' });
    await drafts.choose(caller, nec, []);
    expect(await statuses()).toEqual({ [a]: 'rejected', [b]: 'rejected', [c]: 'rejected' });
  });

  it('refuses an occupation that was not proposed for the field', async () => {
    await expect(drafts.choose(caller, nec, ['0000-00'])).rejects.toMatchObject({ code: 'not_found' });
  });
});
