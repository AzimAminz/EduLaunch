import { randomUUID } from 'node:crypto';
import { connectTestDatabase } from '@edulaunch/nest-kit/testing';
import { eq, inArray } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';
import { DrizzleProgramRepository } from '../../modules/programmes/infrastructure/drizzle-program.repository.js';
import { DrizzleRequirementRepository } from '../../modules/requirements/infrastructure/drizzle-requirement.repository.js';
import { Form4Loader } from './loader.js';
import type { Form4Plan } from './plan.js';

const { db, close } = connectTestDatabase(schema);
const loader = new Form4Loader(db);
const programmes = new DrizzleProgramRepository(db);
const requirements = new DrizzleRequirementRepository(db);
const admin = randomUUID();
const [inst, a, b] = [randomUUID(), randomUUID(), randomUUID()];
const past = new Date('2020-01-01T00:00:00Z');
const later = new Date('2099-01-01T00:00:00Z');

/** Two courses at a college of their own, so the real data is never touched. */
const plan = (note = 'Lama', line = 'Berminat dengan program dipohon.', collectedAt = past): Form4Plan => ({
  institutions: [{ id: inst, name: `Kolej Vokasional Ujian ${inst}`, shortName: 'KV Ujian', type: 'vocational_college', websiteUrl: null }],
  programmes: [a, b].map((id, i) => ({
    id,
    institutionId: inst,
    label: `KV Ujian: ${i ? 'B' : 'A'}`,
    details: { name: `Kursus Ujian ${i}`, studyLevel: 'form4_stream', durationSemesters: 4, fieldIds: [], hasInterview: true, isStem: false, isTvet: true, note, sourceUrl: 'https://example.com/kv' },
    requirement: { sourceUrl: 'https://example.com/syarat', rules: [[{ conditionType: 'declaration', part: 'general', officialText: line }]] },
    collectedAt,
  })),
});
const publish = async (id: string) => {
  const p = (await programmes.findById(id))!;
  p.publish(admin);
  await programmes.save(p);
  const r = (await requirements.findOpen(id, 'form3', null))!;
  r.publish(admin);
  await requirements.save(r);
};

afterAll(async () => {
  await db.delete(schema.programs).where(inArray(schema.programs.id, [a, b]));
  await db.delete(schema.institutions).where(eq(schema.institutions.id, inst));
  await close();
});

describe('Form4Loader', () => {
  it('reports without saving when only checking', async () => {
    const r = await loader.run(plan(), { check: true });
    expect(r.newProgrammes).toEqual(['KV Ujian: A', 'KV Ujian: B']);
    expect(await programmes.findById(a)).toBeNull();
  });

  it('writes drafts once, and nothing on a second run', async () => {
    await loader.run(plan());
    expect((await programmes.findById(a))!.status).toBe('draft');
    expect((await requirements.findOpen(a, 'form3', null))!.rules).toHaveLength(1);
    const again = await loader.run(plan());
    expect([again.newInstitutions, again.newProgrammes, again.updatedDrafts, again.proposedChanges, again.leftToAdmin]).toEqual([[], [], [], [], []]);
  });

  it('updates its own drafts and leaves one an admin edited', async () => {
    const p = (await programmes.findById(b))!;
    p.edit(admin, { note: 'Suntingan admin' });
    await programmes.save(p);
    const r = await loader.run(plan('Baharu'));
    expect(r.updatedDrafts).toEqual(['KV Ujian: A']);
    expect(r.leftToAdmin).toEqual(['KV Ujian: B']);
    expect((await programmes.findById(b))!.toSnapshot().note).toBe('Suntingan admin');
  });

  it('leaves a published programme alone when the data is older than its last change', async () => {
    await publish(a);
    const r = await loader.run(plan('Lain', 'Syarat lain.'));
    expect(r.proposedChanges).toEqual([]);
    expect((await programmes.findById(a))!.pending).toBeNull();
  });

  it('proposes newer data beside what students see, once', async () => {
    const next = plan('Sesi baharu', 'Syarat sesi baharu.', later);
    const r = await loader.run(next);
    expect(r.proposedChanges).toEqual(['KV Ujian: A']);
    const p = (await programmes.findById(a))!;
    expect([p.toSnapshot().note, p.pending!.details.note]).toEqual(['Baharu', 'Sesi baharu']);
    expect((await requirements.findLatestPublished(a, 'form3', null))!.rules[0]!.officialText).toBe('Berminat dengan program dipohon.');
    expect((await requirements.findOpen(a, 'form3', null))!.rules[0]!.officialText).toBe('Syarat sesi baharu.');
    expect((await loader.run(next)).proposedChanges).toEqual([]);
  });

  it('lists a course the portal dropped, and keeps it', async () => {
    const next = plan('Sesi baharu', 'Syarat sesi baharu.', later);
    const r = await loader.run({ ...next, programmes: next.programmes.slice(0, 1) });
    expect(r.noLongerListed).toContain('KV Ujian: Kursus Ujian 1');
    expect(await programmes.findById(b)).not.toBeNull();
  });

  it('leaves an archived programme as it is', async () => {
    const p = (await programmes.findById(a))!;
    p.archive();
    await programmes.save(p);
    const open = (await requirements.findOpen(a, 'form3', null))!;
    await requirements.delete(open.id);
    const r = await loader.run(plan('Lagi', 'Lagi.', later));
    expect(r.proposedChanges).toEqual([]);
    expect(await requirements.findOpen(a, 'form3', null)).toBeNull();
  });
});
