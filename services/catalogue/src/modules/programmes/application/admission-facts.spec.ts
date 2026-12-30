import { InMemoryEventBus } from '@edulaunch/nest-kit';
import { Events } from '@edulaunch/contracts';
import { NO_FACTS, Program } from '../domain/program.js';
import type { ProgramRepository } from '../domain/program.repository.js';
import { SetAverageMerit } from './manage-programme.use-cases.js';

type Merit = { intakeYear: number; value: number } | null;

const run = async (publishStatus: 'published' | 'draft', from: Merit, to: Merit) => {
  let merit = from;
  const program = Program.restore('p', {
    ...NO_FACTS, name: 'Diploma E-Dagang', studyLevel: 'diploma', institutionId: 'i', durationSemesters: 6, fieldIds: [],
    publishStatus, preparedBy: 'a', approvedBy: null, returnReason: null, pending: null,
  });
  const repo = {
    findById: async () => program,
    admissionFacts: async () => new Map([['p', { entryRoutes: ['spm'], averageMerit: merit }]]),
    setAverageMerit: async (_: string, next: Merit) => void (merit = next),
  };
  const events = new InMemoryEventBus();
  await new SetAverageMerit(repo as unknown as ProgramRepository, events).execute({ id: 'p', averageMerit: to });
  return { merit, events: events.published.map((e) => e.name) };
};

describe('SetAverageMerit', () => {
  const m = { intakeYear: 2026, value: 80 };

  it('tells recommendations, which keep a copy, when a published programme gets another average merit', async () => {
    expect(await run('published', null, m)).toEqual({ merit: m, events: [Events.ProgrammeChanged] });
    expect(await run('published', m, null)).toEqual({ merit: null, events: [Events.ProgrammeChanged] });
  });

  it('stays quiet when nothing changed, or students cannot see the programme', async () => {
    expect((await run('published', m, { ...m })).events).toEqual([]);
    expect((await run('draft', null, m)).events).toEqual([]);
  });
});
