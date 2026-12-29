import { InMemoryEventBus } from '@edulaunch/nest-kit';
import { Events } from '@edulaunch/contracts';
import { NO_FACTS, Program } from '../domain/program.js';
import type { ProgramRepository } from '../domain/program.repository.js';
import { ChangeProgrammeStatus, type ProgrammeAction } from './manage-programme.use-cases.js';

const run = async (publishStatus: 'published' | 'archived', action: ProgrammeAction['action']) => {
  const program = Program.restore('p', {
    ...NO_FACTS, name: 'Diploma E-Dagang', studyLevel: 'diploma', institutionId: 'i', durationSemesters: 6, fieldIds: [],
    publishStatus, preparedBy: 'a', approvedBy: null, returnReason: null, pending: null,
  });
  const events = new InMemoryEventBus();
  await new ChangeProgrammeStatus({ findById: async () => program, save: async () => {} } as unknown as ProgramRepository, events).execute({ id: 'p', adminId: 'a', action });
  return events.published.map((e) => e.name);
};

describe('ChangeProgrammeStatus', () => {
  it('tells the other services when students can no longer see a programme', async () => {
    expect(await run('published', 'archive')).toEqual([Events.ProgrammeChanged]);
    expect(await run('published', 'unpublish')).toEqual([Events.ProgrammeChanged]);
  });

  it('stays quiet when nothing changes for students', async () => {
    expect(await run('archived', 'reopen')).toEqual([]);
  });
});
