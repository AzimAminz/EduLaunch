import { Body, Controller, HttpCode, Inject, Injectable, Module, Post } from '@nestjs/common';
import { DomainError, createEvent, type UseCase } from '@edulaunch/ddd';
import { Events } from '@edulaunch/contracts';
import { CurrentCaller, EventBus, Roles, ZodPipe, type Caller } from '@edulaunch/nest-kit';
import { z } from 'zod';
import { ProgrammesModule } from '../programmes/programmes.module.js';
import { ProgramRepository } from '../programmes/domain/program.repository.js';
import { RequirementsModule } from '../requirements/requirements.module.js';
import { RequirementRepository } from '../requirements/domain/requirement.repository.js';

export interface PublishResult {
  published: string[];
  /** Programmes left as they were, with the rule that stopped each. */
  failed: Array<{ id: string; code: string }>;
  /** Requirement drafts published along, and those left as drafts (no lines, or no source link). */
  requirements: number;
  requirementsLeft: number;
}

/**
 * Publishes programmes for students, each with its requirement drafts: a programme students can see but cannot check
 * themselves against helps nobody. A programme that is already published gets its pending change and its requirement
 * drafts. One that cannot be published is reported; the others still go through.
 */
@Injectable()
export class PublishProgrammes implements UseCase<{ ids: string[]; adminId: string }, PublishResult> {
  constructor(
    private readonly programs: ProgramRepository,
    private readonly requirements: RequirementRepository,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  async execute({ ids, adminId }: { ids: string[]; adminId: string }) {
    const out: PublishResult = { published: [], failed: [], requirements: 0, requirementsLeft: 0 };
    for (const id of new Set(ids)) {
      try {
        const program = await this.programs.findById(id);
        if (!program) throw new DomainError('not_found', 'No such programme');
        const open = await this.requirements.findOpenOf(id);
        // Publishing also covers "nothing new but its requirements"; with nothing at all the aggregate refuses.
        if (program.hasUnpublished || open.length === 0 || program.status === 'archived') {
          program.publish(adminId);
          await this.programs.save(program);
          await this.events.publish([createEvent(Events.ProgrammeChanged, { programId: id })]);
        }
        for (const req of open) {
          if (req.publishProblem) {
            out.requirementsLeft += 1;
            continue;
          }
          req.publish(adminId);
          await this.requirements.save(req);
          await this.events.publish(req.pullEvents());
          out.requirements += 1;
        }
        out.published.push(id);
      } catch (err) {
        if (!(err instanceof DomainError)) throw err;
        out.failed.push({ id, code: err.code });
      }
    }
    return out;
  }
}

const PublishBody = z.object({ ids: z.array(z.uuid()).min(1).max(50) });

@Controller('programmes')
@Roles('admin')
export class PublishingController {
  constructor(private readonly publish: PublishProgrammes) {}

  @Post('publish')
  @HttpCode(200)
  run(@Body(new ZodPipe(PublishBody)) body: z.infer<typeof PublishBody>, @CurrentCaller() caller: Caller) {
    return this.publish.execute({ ids: body.ids, adminId: caller.userId });
  }
}

@Module({ imports: [ProgrammesModule, RequirementsModule], controllers: [PublishingController], providers: [PublishProgrammes] })
export class PublishingModule {}
