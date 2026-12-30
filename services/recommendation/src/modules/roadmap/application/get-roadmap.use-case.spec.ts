import type { Caller } from '@edulaunch/nest-kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogueGateway, NO_SKILLS, ProfileGateway, TextEmbedder, type SkillsList } from '../../recommendations/application/ports.js';
import { INTERESTS, grades, student, testCatalogue } from '../fixtures/catalogue.js';
import { GetRoadmap, RoadmapCatalogue } from './get-roadmap.use-case.js';

const caller = {} as Caller;
const { data } = testCatalogue();

function setup(snapshot = student({}), similarity: TextEmbedder['similarity'] = async () => null, skills: () => Promise<SkillsList> = async () => NO_SKILLS) {
  const catalogue = {
    programmesAt: vi.fn(async () => [...data.programmes]),
    publishedRequirements: vi.fn(async () => [...data.requirements]),
    subjects: vi.fn(async () => [...data.subjects]),
    fields: vi.fn(async () => [...data.fields]),
    necFields: vi.fn(async () => new Map()),
    activityFields: vi.fn(async () => new Map()),
  };
  const gateway = catalogue as unknown as CatalogueGateway;
  const kept = new RoadmapCatalogue(gateway, { skills });
  const embedder = { similarity: vi.fn(similarity) };
  const profile = { studentIdFor: async () => snapshot.studentId, snapshot: async () => snapshot } as unknown as ProfileGateway;
  return { catalogue, kept, embedder, get: new GetRoadmap(profile, gateway, kept, embedder as unknown as TextEmbedder) };
}

describe('GetRoadmap', () => {
  const ask = { caller, field: 'computer_science', viewAs: null };

  it('looks again after a minute, not ten, when the skills courses were missing', async () => {
    vi.useFakeTimers();
    try {
      const { get, catalogue } = setup();
      await get.execute(ask);
      vi.advanceTimersByTime(61_000);
      await get.execute(ask);
      expect(catalogue.programmesAt).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the catalogue once for many visits, and again after a published change', async () => {
    const { get, kept, catalogue } = setup();
    await Promise.all([get.execute(ask), get.execute(ask)]);
    await get.execute(ask);
    expect(catalogue.programmesAt).toHaveBeenCalledTimes(1);
    kept.clear();
    await get.execute(ask);
    expect(catalogue.programmesAt).toHaveBeenCalledTimes(2);
  });

  it('tries again after the catalogue could not be read', async () => {
    const { get, catalogue } = setup();
    catalogue.programmesAt.mockRejectedValueOnce(new Error('down'));
    await expect(get.execute(ask)).rejects.toThrow('down');
    expect((await get.execute(ask)).selected?.key).toBe('computer_science');
  });

  it('puts nothing of the student into another qualification\'s path', async () => {
    const own = student({ educationLevel: 'after_preu', higherQualification: 'stpm', cgpa: 4, muetBand: 5, riasec: INTERESTS.computing, grades: grades('spm', { Matematik: 'A' }) });
    const r = await setup(own).get.execute({ ...ask, viewAs: 'igcse' });
    expect(r).toMatchObject({ stage: 'igcse', unverified: true, selected: { targets: null } });
    expect(r.picks.flatMap((p) => p.reasons).some((x) => x.code === 'strengths')).toBe(false);
  });

  it('orders college courses by meaning, and stands without the language model', async () => {
    const s = student({ educationLevel: 'form1_3', riasec: INTERESTS.handsOn, grades: grades('school', { Matematik: 'B', Sains: 'B' }) });
    const wanted = { ...ask, field: 'mechanical_engineering' };
    const colleges = (r: Awaited<ReturnType<GetRoadmap['execute']>>) => r.selected!.streams.filter((x) => x.kind === 'college');
    const off = colleges(await setup(s, async () => Promise.reject(new Error('no model'))).get.execute(wanted));
    expect(off.length).toBeGreaterThan(1);
    const last = off.at(-1)!;
    const on = colleges(await setup(s, async (_q, texts) => texts.map((t) => (t === last.name ? 0.95 : 0.7))).get.execute(wanted));
    expect(on[0]!.programId).toBe(last.programId);
  });

  it('uses the fields college courses were placed in, and stands when the skills list cannot be read', async () => {
    const s = student({ educationLevel: 'form1_3', riasec: INTERESTS.handsOn, grades: grades('school', { Matematik: 'B', Sains: 'B' }) });
    const wanted = { ...ask, field: 'mechanical_engineering' };
    const college = data.programmes.find((p) => p.studyLevel === 'form4_stream' && p.campuses.length > 0)!;
    const placed = setup(s, undefined, async () => ({ ...NO_SKILLS, colleges: [{ name: college.name, field: 'mechanical_engineering' }] }));
    const r = await placed.get.execute(wanted);
    expect(r.selected!.streams.filter((x) => x.kind === 'college').map((x) => x.programId)).toEqual([college.id]);
    expect(placed.embedder.similarity).not.toHaveBeenCalled();
    const down = await setup(s, undefined, async () => Promise.reject(new Error('down'))).get.execute(wanted);
    expect(down.selected).toMatchObject({ skills: [], colleges: [] });
  });
});
