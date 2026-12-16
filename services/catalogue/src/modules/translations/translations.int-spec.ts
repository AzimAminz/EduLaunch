import { randomUUID } from 'node:crypto';
import { connectTestDatabase } from '@edulaunch/nest-kit/testing';
import { inArray } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';
import { AdminQueries } from '../admin/admin.module.js';
import { Translations, type LocalTranslator } from './translations.module.js';

const { db, close } = connectTestDatabase(schema);
const translations = new Translations(db, {} as LocalTranslator);
const queries = new AdminQueries(db);
const caller = { userId: randomUUID(), role: 'admin' } as Parameters<Translations['decide']>[0];

const tag = `IT${randomUUID().slice(0, 8)}`;
const [a, b] = [randomUUID(), randomUUID()];
const shared = `Lulus temu duga ${tag}.`;
const own = `Lulus ujian ${tag}.`;
const names = [`Diploma A ${tag}`, `Diploma B ${tag}`];

beforeAll(async () => {
  await db.insert(schema.programs).values([a, b].map((id, i) => ({ id, name: names[i]!, studyLevel: 'diploma' as const, publishStatus: 'draft' as const })));
  for (const [programId, texts] of [[a, [shared, own]], [b, [shared]]] as const) {
    const requirementId = randomUUID();
    await db.insert(schema.requirements).values({ id: requirementId, programId, preparedBy: randomUUID(), entryRoute: 'spm', versionNo: 1 });
    await db.insert(schema.requirementConditions).values(texts.map((officialText, i) => ({ requirementId, orGroup: i, conditionType: 'note' as const, officialText, position: i })));
  }
  await db.insert(schema.translations).values([
    ...names.map((source) => ({ kind: 'programme_name' as const, source, translated: source, method: 'rules' as const, status: 'approved' as const })),
    { kind: 'requirement', source: shared, translated: `Pass an interview ${tag}.`, method: 'ai', status: 'approved' },
    { kind: 'requirement', source: own, method: 'ai', status: 'rejected' },
  ]);
});

afterAll(async () => {
  await db.delete(schema.programs).where(inArray(schema.programs.id, [a, b]));
  await db.delete(schema.translations).where(inArray(schema.translations.source, [...names, shared, own]));
  await close();
});

const waiting = async () => (await queries.programmes({ query: tag, untranslated: true, page: 1, pageSize: 10 })).items.map((p) => p.id);

describe('Translations of one programme (integration)', () => {
  it('lists its name and sentences in order, with how many programmes share each', async () => {
    const texts = await translations.ofProgramme(a);
    expect(texts.map((x) => [x.part, x.source, x.usedBy, x.waiting])).toEqual([
      ['name', names[0], 1, false],
      ['sentence', shared, 2, false],
      ['sentence', own, 1, true],
    ]);
    await expect(translations.ofProgramme(randomUUID())).rejects.toMatchObject({ code: 'not_found' });
  });

  it('finds programmes with untranslated text until an admin decides it', async () => {
    expect(await waiting()).toEqual([a]);
    const id = (await translations.ofProgramme(a)).find((x) => x.source === own)!.id!;
    await translations.decide(caller, id, { action: 'reject' });
    expect(await waiting()).toEqual([]);
    await translations.decide(caller, id, { action: 'edit', translated: `Pass a test ${tag}.` });
    expect((await translations.ofProgramme(a)).find((x) => x.source === own)).toMatchObject({ translated: `Pass a test ${tag}.`, method: 'admin', status: 'approved', waiting: false });
  });
});
