import { Inject, Injectable } from '@nestjs/common';
import { DomainError, NotFoundError, createEvent, type UseCase } from '@edulaunch/ddd';
import { EventBus } from '@edulaunch/nest-kit';
import { Events, isEntryRoute } from '@edulaunch/contracts';
import { randomUUID } from 'node:crypto';
import { Program, type ProgramDetails } from '../domain/program.js';
import { ProgramRepository } from '../domain/program.repository.js';

/** Catches unknown institutions and fields here, so the admin gets a clear message instead of a database error. */
async function checkReferences(programs: ProgramRepository, programId: string | null, d: Partial<ProgramDetails>) {
  if (d.institutionId && !(await programs.institutionExists(d.institutionId))) throw new DomainError('invalid_program', 'Choose an institution from the list');
  const fieldIds = d.fieldIds ?? [];
  const found = await programs.existingFieldIds(fieldIds);
  if (found.length !== new Set(fieldIds).size) throw new DomainError('invalid_program', 'Choose fields from the list');
  if (d.necCode && !(await programs.necCodeExists(d.necCode))) throw new DomainError('invalid_program', 'Choose an NEC field from the list');
  const upu = d.programCode?.trim().toUpperCase();
  if (upu && (await programs.upuCodeTaken(upu, programId))) throw new DomainError('upu_code_taken', `Another programme already uses the code ${upu}`);
}

/**
 * Changes entry routes or the average merit, which apply at once. Recommendations keep a copy of both, so when a
 * published programme's really changed they are told to work them out again.
 */
async function changeAdmission(programs: ProgramRepository, events: EventBus, id: string, change: () => Promise<void>) {
  const program = await programs.findById(id);
  if (!program) throw new NotFoundError('Programme', id);
  const facts = async () => JSON.stringify((await programs.admissionFacts([id])).get(id));
  const before = await facts();
  await change();
  if (program.status === 'published' && (await facts()) !== before) await events.publish([createEvent(Events.ProgrammeChanged, { programId: id })]);
}

@Injectable()
export class CreateProgramme implements UseCase<ProgramDetails & { adminId: string }, { id: string }> {
  constructor(private readonly programs: ProgramRepository) {}

  async execute({ adminId, ...details }: ProgramDetails & { adminId: string }) {
    await checkReferences(this.programs, null, details);
    const program = Program.create(randomUUID(), details, adminId);
    await this.programs.save(program);
    return { id: program.id };
  }
}

export type UpdateProgrammeInput = Partial<ProgramDetails> & { id: string; adminId: string };

@Injectable()
export class UpdateProgramme implements UseCase<UpdateProgrammeInput, { status: string }> {
  constructor(private readonly programs: ProgramRepository) {}

  async execute({ id, adminId, ...details }: UpdateProgrammeInput) {
    const program = await this.programs.findById(id);
    if (!program) throw new NotFoundError('Programme', id);
    await checkReferences(this.programs, id, details);
    program.edit(adminId, details);
    await this.programs.save(program);
    return { status: program.status };
  }
}

export type ProgrammeAction = { action: 'discard' | 'archive' | 'reopen' | 'unpublish' };

/** Status changes other than publishing (see the publishing module): one entry point so the rules stay in the aggregate. */
@Injectable()
export class ChangeProgrammeStatus implements UseCase<{ id: string; adminId: string } & ProgrammeAction, { status: string }> {
  constructor(
    private readonly programs: ProgramRepository,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  async execute(input: { id: string; adminId: string } & ProgrammeAction) {
    const program = await this.programs.findById(input.id);
    if (!program) throw new NotFoundError('Programme', input.id);
    if (input.action === 'discard') program.discardChanges();
    else if (input.action === 'archive') program.archive();
    else if (input.action === 'reopen') program.reopen(input.adminId);
    else program.unpublish(input.adminId);
    await this.programs.save(program);
    // Discarding a change or reopening an archived programme changes nothing students see.
    if (input.action === 'archive' || input.action === 'unpublish') await this.events.publish([createEvent(Events.ProgrammeChanged, { programId: input.id })]);
    return { status: program.status };
  }
}

/** Deletes a draft or archived programme with its requirements. Published ones are archived first. */
/** Records which entry routes a programme takes candidates from, as the official source lists them. */
@Injectable()
export class SetEntryRoutes implements UseCase<{ id: string; routes: Array<{ entryRoute: string; sourceCategory: string | null }> }, void> {
  constructor(
    private readonly programs: ProgramRepository,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  async execute({ id, routes }: { id: string; routes: Array<{ entryRoute: string; sourceCategory: string | null }> }) {
    const unknown = routes.find((r) => !isEntryRoute(r.entryRoute));
    if (unknown) throw new DomainError('invalid_program', `Unknown entry route ${unknown.entryRoute}`);
    await changeAdmission(this.programs, this.events, id, () => this.programs.replaceEntryRoutes(id, routes));
  }
}

/** Removes one entry route from a programme (its requirement versions, if any, are kept). */
@Injectable()
export class RemoveEntryRoute implements UseCase<{ id: string; entryRoute: string; categories?: string[] }, void> {
  constructor(
    private readonly programs: ProgramRepository,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  async execute({ id, entryRoute, categories }: { id: string; entryRoute: string; categories?: string[] }) {
    if (!isEntryRoute(entryRoute)) throw new DomainError('invalid_program', `Unknown entry route ${entryRoute}`);
    await changeAdmission(this.programs, this.events, id, () => this.programs.removeEntryRoute(id, entryRoute, categories));
  }
}

/** Keeps the average merit an official source published for one intake year (shown later with offer chances). */
@Injectable()
export class RecordAverageMerit implements UseCase<{ id: string; intakeYear: number; averageMerit: number }, void> {
  constructor(
    private readonly programs: ProgramRepository,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  async execute({ id, intakeYear, averageMerit }: { id: string; intakeYear: number; averageMerit: number }) {
    await changeAdmission(this.programs, this.events, id, () => this.programs.recordAverageMerit(id, intakeYear, averageMerit));
  }
}

/** The average merit as the admin left it in the programme form: corrected, or taken off (null). */
@Injectable()
export class SetAverageMerit implements UseCase<{ id: string; averageMerit: { intakeYear: number; value: number } | null }, void> {
  constructor(
    private readonly programs: ProgramRepository,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  async execute({ id, averageMerit }: { id: string; averageMerit: { intakeYear: number; value: number } | null }) {
    await changeAdmission(this.programs, this.events, id, () => this.programs.setAverageMerit(id, averageMerit));
  }
}

@Injectable()
export class DeleteProgramme implements UseCase<{ id: string }, void> {
  constructor(
    private readonly programs: ProgramRepository,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  async execute({ id }: { id: string }) {
    const program = await this.programs.findById(id);
    if (!program) throw new NotFoundError('Programme', id);
    program.assertDeletable();
    await this.programs.delete(id);
    await this.events.publish([createEvent(Events.ProgrammeDeleted, { programId: id })]);
  }
}
