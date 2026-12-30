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
const job = `Jurulatih ${tag}`;
const names = [`Diploma A ${tag}`, `Diploma B ${tag}`];

beforeAll(async () => {
  await db.insert(schema.programs).values([a, b].map((id, i) => ({ id, name: names[i]!, careers: [job], studyLevel: 'diploma' as const, publishStatus: 'draft' as const })));
  for (const [programId, texts] of [[a, [shared, own]], [b, [shared]]] as const) {
    const requirementId = randomUUID();
    await db.insert(schema.requirements).values({ id: requirementId, programId, preparedBy: randomUUID(), entryRoute: 'spm', versionNo: 1 });
    await db.insert(schema.requirementConditions).values(texts.map((officialText, i) => ({ requirementId, orGroup: i, conditionType: 'note' as const, officialText, position: i })));
  }
  await db.insert(schema.translations).values([
    ...names.map((source) => ({ kind: 'programme_name' as const, source, translated: source, method: 'rules' as const, status: 'approved' as const })),
    { kind: 'requirement', source: shared, translated: `Pass an interview ${tag}.`, method: 'ai', status: 'approved' },
    { kind: 'career', source: job, translated: `Trainer ${tag}`, method: 'ai', status: 'approved' },
    { kind: 'requirement', source: own, method: 'ai', status: 'rejected' },
  ]);
});

afterAll(async () => {
  await db.delete(schema.programs).where(inArray(schema.programs.id, [a, b]));
  await db.delete(schema.translations).where(inArray(schema.translations.source, [...names, job, shared, own]));
  await close();
});

const waiting = async () => (await queries.programmes({ query: tag, untranslated: true, page: 1, pageSize: 10 })).items.map((p) => p.id);

describe('Translations of one programme (integration)', () => {
  it('repairs texts stored before they were tidied, once', async () => {
    const [before] = await db.select({ id: schema.requirementConditions.id }).from(schema.requirementConditions).where(inArray(schema.requirementConditions.officialText, [own]));
    const where = inArray(schema.requirementConditions.id, [before!.id]);
    await db.update(schema.requirementConditions).set({ officialText: `Gred B dalam ${tag}: Tari / Lakonan / Tari / Lakonan /` }).where(where);
    await translations.tidyStored();
    expect(await db.select({ text: schema.requirementConditions.officialText }).from(schema.requirementConditions).where(where)).toEqual([{ text: `Gred B dalam ${tag}: Tari / Lakonan` }]);
    expect(await translations.tidyStored()).toBe(0);
    await db.update(schema.requirementConditions).set({ officialText: own }).where(where);
  });

  it('tries a job title the other way when it comes back unchanged, and refuses a text that lost a number', async () => {
    const asked: string[] = [];
    const model = {
      translate: async (_kind: string, text: string, from: string) => {
        asked.push(`${from}:${text}`);
        return text === 'Field trainer' && from === 'en' ? 'Jurulatih lapangan' : text === 'Animator 3D' ? text : text === 'Field trainer' ? text : 'A diploma';
      },
    } as unknown as LocalTranslator;
    const read = (kind: 'career' | 'programme_name', source: string) => new Translations(db, model).read({ kind, source, sourceLanguage: 'ms' }, []);
    expect(await read('career', 'Field trainer')).toEqual({ sourceLanguage: 'en', translated: 'Jurulatih lapangan' });
    expect(asked).toEqual(['ms:Field trainer', 'en:Field trainer']);
    expect(await read('career', 'Animator 3D')).toEqual({ sourceLanguage: 'ms', translated: 'Animator 3D' });
    expect(await read('programme_name', 'Diploma 2u2i')).toEqual({ sourceLanguage: 'ms', translated: null });
  });

  it('lets an admin who waits for a suggestion go before the background run', async () => {
    const asked: string[] = [];
    let answer = (_: string) => {};
    const model = {
      translate: (_kind: string, text: string) => {
        asked.push(text);
        return text === 'Yuran' ? new Promise<string>((r) => (answer = r)) : Promise.resolve('A note in English');
      },
    } as unknown as LocalTranslator;
    const own = new Translations(db, model);
    const suggested = own.suggest('detail', 'Yuran', 'ms');
    await vi.waitFor(() => expect(asked).toEqual(['Yuran']));
    const background = own.read({ kind: 'detail', source: 'Catatan dalam Melayu', sourceLanguage: 'ms' }, []);
    await new Promise((r) => setTimeout(r, 700));
    expect(asked).toEqual(['Yuran']);
    answer('Fees');
    expect((await suggested).translated).toBe('Fees');
    expect((await background).translated).toBe('A note in English');
  });

  it('lists its name and sentences in order, with how many programmes share each', async () => {
    const texts = await translations.ofProgramme(a);
    expect(texts.map((x) => [x.part, x.source, x.usedBy, x.waiting])).toEqual([
      ['name', names[0], 1, false],
      ['career', job, 2, false],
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
