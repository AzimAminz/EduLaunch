import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Logger, Module, OnApplicationBootstrap, OnApplicationShutdown, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { DomainError, NotFoundError } from '@edulaunch/ddd';
import { CurrentCaller, DRIZZLE, InternalHeaders, Roles, ZodPipe, type Caller, type Database } from '@edulaunch/nest-kit';
import { and, desc, eq, isNull, lte } from 'drizzle-orm';
import { z } from 'zod';
import * as schema from '../../infrastructure/db/schema.js';
import { env } from '../../config.js';
import { RESULT_EXAMS, invalidAnnouncement, malaysiaToday, type ResultExam } from './result-release-rules.js';

const { resultReleases, notifications } = schema;
const CHECK_EVERY_MS = 60 * 60 * 1000;
const INSERT_BATCH = 500;

/** Port: the students who still have to enter an exam's results (owned by the profile service). */
export abstract class ResultAudience {
  abstract awaiting(exam: ResultExam): Promise<string[]>;
}

@Injectable()
class HttpResultAudience extends ResultAudience {
  async awaiting(exam: ResultExam): Promise<string[]> {
    const res = await fetch(new URL(`/internal/students/awaiting-results/${exam}`, env.PROFILE_URL), {
      headers: { [InternalHeaders.token]: env.INTERNAL_TOKEN },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`profile service returned ${res.status}`);
    return z.array(z.uuid()).parse(await res.json());
  }
}

/**
 * Sends each announcement once, on its release date (Malaysian time): checked when the service starts, every hour,
 * and right after an admin saves one. An announcement is claimed before sending, so two instances never send it
 * twice; if the students cannot be listed, it is released again to retry on the next check.
 */
@Injectable()
export class ResultReleaseSender implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ResultReleaseSender.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database<typeof schema>,
    private readonly audience: ResultAudience,
  ) {}

  onApplicationBootstrap() {
    void this.sendDue();
    this.timer = setInterval(() => void this.sendDue(), CHECK_EVERY_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  async sendDue(now = new Date()): Promise<number> {
    const due = await this.db
      .select({ id: resultReleases.id })
      .from(resultReleases)
      .where(and(isNull(resultReleases.sentAt), lte(resultReleases.releaseDate, malaysiaToday(now))));
    let sent = 0;
    for (const { id } of due) {
      const [release] = await this.db
        .update(resultReleases)
        .set({ sentAt: now })
        .where(and(eq(resultReleases.id, id), isNull(resultReleases.sentAt)))
        .returning();
      if (!release) continue;
      try {
        const userIds = await this.audience.awaiting(release.exam);
        const data = { exam: release.exam, year: release.examYear };
        const message = `${release.exam.toUpperCase()} ${release.examYear} results are out. Enter your results to check where you stand.`;
        for (let i = 0; i < userIds.length; i += INSERT_BATCH) {
          await this.db.insert(notifications).values(userIds.slice(i, i + INSERT_BATCH).map((userId) => ({ userId, type: 'results_released', message, data })));
        }
        await this.db.update(resultReleases).set({ recipients: userIds.length }).where(eq(resultReleases.id, id));
        this.logger.log(`Told ${userIds.length} students that ${release.exam} ${release.examYear} results are out`);
        sent += 1;
      } catch (err) {
        await this.db.update(resultReleases).set({ sentAt: null }).where(eq(resultReleases.id, id));
        this.logger.warn(`Could not send ${release.exam} ${release.examYear}; will try again: ${(err as Error).message}`);
      }
    }
    return sent;
  }
}

const AnnouncementBody = z.object({
  exam: z.enum(RESULT_EXAMS),
  examYear: z.number().int(),
  releaseDate: z.iso.date(),
  sourceUrl: z.string().trim().max(500),
});

/** Admins record official result-release dates; students who still need to enter those results are told on the day. */
@Roles('admin')
@Controller('result-releases')
class ResultReleasesController {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database<typeof schema>,
    private readonly sender: ResultReleaseSender,
  ) {}

  @Get()
  list() {
    return this.db.select().from(resultReleases).orderBy(desc(resultReleases.releaseDate)).limit(50);
  }

  @Post()
  async create(@CurrentCaller() caller: Caller, @Body(new ZodPipe(AnnouncementBody)) body: z.infer<typeof AnnouncementBody>) {
    const problem = invalidAnnouncement(body, malaysiaToday(new Date()));
    if (problem) throw new DomainError(`invalid_${problem}`, `The announcement's ${problem.replace('_', ' ')} is not valid`);
    const [existing] = await this.db
      .select({ id: resultReleases.id })
      .from(resultReleases)
      .where(and(eq(resultReleases.exam, body.exam), eq(resultReleases.examYear, body.examYear)));
    if (existing) throw new DomainError('duplicate', `${body.exam} ${body.examYear} has already been announced`);
    const [row] = await this.db.insert(resultReleases).values({ ...body, createdBy: caller.userId }).returning();
    // A release dated today or earlier goes out now, not at the next hourly check.
    await this.sender.sendDue();
    const [saved] = await this.db.select().from(resultReleases).where(eq(resultReleases.id, row!.id));
    return saved;
  }

  /** Only an announcement not sent yet can be removed (a wrong date, say); a sent one stays as a record. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const [row] = await this.db.select().from(resultReleases).where(eq(resultReleases.id, id));
    if (!row) throw new NotFoundError('ResultRelease', id);
    if (row.sentAt) throw new DomainError('already_sent', 'This announcement has been sent to students');
    await this.db.delete(resultReleases).where(and(eq(resultReleases.id, id), isNull(resultReleases.sentAt)));
  }
}

@Module({
  controllers: [ResultReleasesController],
  providers: [{ provide: ResultAudience, useClass: HttpResultAudience }, ResultReleaseSender],
})
export class ResultReleasesModule {}
