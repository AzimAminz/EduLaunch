import { createEvent } from '@edulaunch/ddd';
import { Events } from '@edulaunch/contracts';
import { InMemoryEventBus } from '@edulaunch/nest-kit';
import type { GenerateRecommendations } from './generate-recommendations.use-case.js';
import type { RoadmapCatalogue } from '../../roadmap/application/get-roadmap.use-case.js';
import type { RecommendationStore } from './ports.js';
import { RecomputeOnChange } from './recompute-on-change.listener.js';

const setUp = async () => {
  const events = new InMemoryEventBus();
  const generated: string[] = [];
  let stale = 0;
  let cleared = 0;
  await new RecomputeOnChange(
    events,
    { execute: async ({ studentId }: { studentId: string }) => void generated.push(studentId) } as unknown as GenerateRecommendations,
    { markAllStale: async () => void (stale += 1) } as unknown as RecommendationStore,
    { clear: () => void (cleared += 1) } as unknown as RoadmapCatalogue,
  ).onApplicationBootstrap();
  return { events, generated, stale: () => stale, cleared: () => cleared };
};

describe('RecomputeOnChange', () => {
  it('marks every list out of date when what students can enter changed', async () => {
    const { events, generated, stale, cleared } = await setUp();
    await events.publish([
      createEvent(Events.RequirementPublished, { programId: 'p', requirementId: 'r', versionNo: 1 }),
      createEvent(Events.ProgrammeChanged, { programId: 'p' }),
      createEvent(Events.ProgrammeDeleted, { programId: 'p' }),
      createEvent(Events.InstitutionDeleted, { institutionId: 'i', programIds: ['p'] }),
    ]);
    expect(stale()).toBe(4);
    // The roadmap reads the same catalogue, so what it kept goes too.
    expect(cleared()).toBe(4);
    expect(generated).toEqual([]);
  });

  it("works out only the student's own list when their results changed", async () => {
    const { events, generated, stale } = await setUp();
    await events.publish([createEvent(Events.AcademicRecordConfirmed, { studentId: 's', recordId: 'r' })]);
    expect(generated).toEqual(['s']);
    expect(stale()).toBe(0);
  });
});
