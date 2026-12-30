import { InMemoryEventBus } from '@edulaunch/nest-kit';
import { Events } from '@edulaunch/contracts';
import { NO_FACTS, Program } from '../programmes/domain/program.js';
import type { ProgramRepository } from '../programmes/domain/program.repository.js';
import { LINE_DEFAULTS, Requirement } from '../requirements/domain/requirement.js';
import type { RequirementRepository } from '../requirements/domain/requirement.repository.js';
import { PublishProgrammes } from './publishing.module.js';

const programme = (id: string, publishStatus: 'draft' | 'published' | 'archived' = 'draft') =>
  Program.restore(id, {
    ...NO_FACTS, name: `Diploma ${id}`, studyLevel: 'diploma', institutionId: 'i', durationSemesters: 6, fieldIds: [],
    publishStatus, preparedBy: 'a', approvedBy: null, returnReason: null, pending: null,
  });
const requirement = (id: string, programId: string, sourceUrl: string | null = 'https://contoh.edu.my') =>
  Requirement.draft(id, {
    programId, entryRoute: 'spm', versionNo: 1, sourceUrl, preparedBy: 'a',
    rules: [{ ...LINE_DEFAULTS, id: `${id}-r`, orGroup: 1, conditionType: 'min_credits', subjectId: null, minGrade: null, minValue: 3, officialText: '3 kredit', subjectIds: [] }],
  });

const setUp = (programmes: Program[], requirements: Requirement[]) => {
  const events = new InMemoryEventBus();
  const use = new PublishProgrammes(
    { findById: async (id: string) => programmes.find((p) => p.id === id) ?? null, save: async () => {} } as unknown as ProgramRepository,
    { findOpenOf: async (id: string) => requirements.filter((r) => r.programId === id && r.status !== 'published'), save: async () => {} } as unknown as RequirementRepository,
    events,
  );
  return { use, events };
};

describe('PublishProgrammes', () => {
  it('publishes each programme with its requirements, and leaves a requirement without a source', async () => {
    const [p1, p2] = [programme('p1'), programme('p2')];
    const { use, events } = setUp([p1, p2], [requirement('r1', 'p1'), requirement('r2', 'p2', null)]);
    expect(await use.execute({ ids: ['p1', 'p2', 'p1'], adminId: 'a' })).toEqual({ published: ['p1', 'p2'], failed: [], requirements: 1, requirementsLeft: 1 });
    expect([p1.status, p2.status]).toEqual(['published', 'published']);
    expect(events.published.map((e) => e.name)).toEqual([Events.ProgrammeChanged, Events.RequirementPublished, Events.ProgrammeChanged]);
  });

  it('publishes the requirement drafts of a programme that is already published', async () => {
    const { use, events } = setUp([programme('p1', 'published')], [requirement('r1', 'p1')]);
    expect(await use.execute({ ids: ['p1'], adminId: 'a' })).toMatchObject({ published: ['p1'], requirements: 1 });
    expect(events.published.map((e) => e.name)).toEqual([Events.RequirementPublished]);
  });

  it('reports what cannot be published and goes on with the rest', async () => {
    const { use } = setUp([programme('old', 'archived'), programme('done', 'published'), programme('new')], []);
    const out = await use.execute({ ids: ['old', 'done', 'none', 'new'], adminId: 'a' });
    expect(out.failed).toEqual([{ id: 'old', code: 'conflict' }, { id: 'done', code: 'conflict' }, { id: 'none', code: 'not_found' }]);
    expect(out.published).toEqual(['new']);
  });
});
