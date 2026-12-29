import { Controller, Get, HttpCode, Inject, Injectable, Logger, Module, Param, Post, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { DomainError } from '@edulaunch/ddd';
import { DRIZZLE, Roles, ZodPipe, type Database } from '@edulaunch/nest-kit';
import { and, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import * as schema from '../../infrastructure/db/schema.js';
import { planFor, type AfterForm3Source } from '../../seed/form4/build-plan.js';
import { collectKv } from '../../seed/form4/kv-collector.js';
import { conditionsKnown } from '../../seed/form4/kv-rules.js';
import { KvSnapshot, compareSnapshots } from '../../seed/form4/kv-snapshot.js';
import { Form4Loader } from '../../seed/form4/loader.js';
import { schoolPackages } from '../../seed/form4/school-packages.js';
import { KV_CONDITIONS_URL, KV_COURSES_URL, KV_SNAPSHOT, PACKAGES_CHECKED, PACKAGES_URL, STEM_CRITERIA_URL } from '../../seed/form4/sources.js';
import { expectedSession, kvDue, packagesDue, shouldRead } from './schedule.js';

const readings = schema.afterForm3Readings;
const CHECK_EVERY_MS = 6 * 60 * 60_000;
const FIRST_CHECK_MS = 90_000;
/** Progress is saved every so many pages, not for each one. */
const SAVE_EVERY = 10;

/** Reads the portal; a class of its own so tests can answer without the network. */
@Injectable()
export class KvPortal {
  collect = collectKv;
}

/**
 * Keeps the choices after Form 3 up to date from their own official sources (they are not in ePanduan). The Kolej
 * Vokasional portal is read here; what it says waits until an admin turns it into drafts. The school packages come
 * from KPM circulars, which have no fixed address or layout, so an admin reads those and says so.
 */
@Injectable()
export class AfterForm3 {
  private readonly log = new Logger(AfterForm3.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database<typeof schema>,
    private readonly portal: KvPortal,
  ) {}

  /** The data the catalogue was last given: the newest loaded reading, or the file that comes with the code if that is newer. */
  private async current(): Promise<KvSnapshot> {
    const file = KvSnapshot.parse(JSON.parse(await readFile(KV_SNAPSHOT, 'utf8')));
    const [row] = await this.db
      .select({ snapshot: readings.snapshot })
      .from(readings)
      .where(and(eq(readings.source, 'kv'), eq(readings.status, 'done'), isNotNull(readings.loadedAt)))
      .orderBy(desc(readings.finishedAt))
      .limit(1);
    const loaded = row?.snapshot ? KvSnapshot.parse(row.snapshot) : null;
    return loaded && loaded.collectedAt >= file.collectedAt ? loaded : file;
  }

  /** The newest finished reading, when nobody has made its drafts yet. */
  private async waiting(current: KvSnapshot) {
    const [row] = await this.db.select({ id: readings.id, snapshot: readings.snapshot, loadedAt: readings.loadedAt }).from(readings).where(and(eq(readings.source, 'kv'), eq(readings.status, 'done'))).orderBy(desc(readings.finishedAt)).limit(1);
    if (!row?.snapshot || row.loadedAt) return null;
    const snapshot = KvSnapshot.parse(row.snapshot);
    return snapshot.collectedAt > current.collectedAt ? { id: row.id, snapshot } : null;
  }

  private async last(source: AfterForm3Source) {
    const [row] = await this.db
      .select({ status: readings.status, pagesRead: readings.pagesRead, error: readings.error, startedAt: readings.startedAt, finishedAt: readings.finishedAt })
      .from(readings)
      .where(eq(readings.source, source))
      .orderBy(desc(readings.startedAt))
      .limit(1);
    return row ?? null;
  }

  async status(now = new Date()) {
    const [current, last, check] = await Promise.all([this.current(), this.last('kv'), this.last('kpm')]);
    const waiting = await this.waiting(current);
    const newest = waiting?.snapshot ?? current;
    const checkedAt = check?.finishedAt && check.finishedAt > PACKAGES_CHECKED ? check.finishedAt : PACKAGES_CHECKED;
    return {
      kv: {
        session: newest.session,
        collectedAt: newest.collectedAt,
        colleges: newest.colleges.length,
        courses: newest.courses.length,
        expectedSession: expectedSession(now),
        due: kvDue(newest.session, now),
        last,
        /** What the reading that waits says differently; null when nothing waits. */
        changes: waiting ? compareSnapshots(current, waiting.snapshot) : null,
        conditionsKnown: conditionsKnown(newest.conditions),
        sources: [KV_COURSES_URL, KV_CONDITIONS_URL],
      },
      kpm: { packages: schoolPackages.map((p) => p.name), checkedAt, due: packagesDue(checkedAt, now), sources: [PACKAGES_URL, STEM_CRITERIA_URL] },
    };
  }

  /** Starts a reading and answers at once; it goes on in the background for a few minutes. */
  async start(options: { onlyNewSession?: boolean } = {}): Promise<{ id: string; finished: Promise<void> }> {
    const [row] = await this.db.insert(readings).values({ source: 'kv', status: 'running' }).onConflictDoNothing().returning({ id: readings.id });
    if (!row) throw new DomainError('run_in_progress', 'The portal is being read already');
    return { id: row.id, finished: this.read(row.id, options.onlyNewSession ?? false) };
  }

  private async read(id: string, onlyNewSession: boolean): Promise<void> {
    const save = (values: Partial<typeof readings.$inferInsert>) => this.db.update(readings).set(values).where(eq(readings.id, id));
    let pages = 0;
    try {
      const before = await this.current();
      const newest = (await this.waiting(before))?.snapshot ?? before;
      const after = await this.portal.collect(before, {
        newerThan: onlyNewSession ? newest.session : undefined,
        onPage: (n) => {
          pages = n;
          if (n % SAVE_EVERY === 0) save({ pagesRead: n }).catch(() => undefined);
        },
      });
      const finishedAt = new Date();
      if (!after) await save({ status: 'not_open', pagesRead: pages, finishedAt });
      else {
        const same = JSON.stringify({ ...after, collectedAt: '' }) === JSON.stringify({ ...before, collectedAt: '' });
        await save({ status: 'done', pagesRead: pages, snapshot: after, finishedAt, loadedAt: same ? finishedAt : null });
      }
      this.log.log(`Kolej Vokasional portal: ${after ? `session ${after.session} read` : 'the new session is not open yet'} (${pages} pages)`);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      this.log.warn(`Kolej Vokasional portal could not be read: ${error}`);
      await save({ status: 'failed', pagesRead: pages, error: error.slice(0, 500), finishedAt: new Date() }).catch(() => undefined);
    }
  }

  /** Makes or updates the drafts from the newest data. Nothing is published, and drafts an admin edited are left alone. */
  async load(source: AfterForm3Source) {
    const current = await this.current();
    const waiting = source === 'kv' ? await this.waiting(current) : null;
    const report = await new Form4Loader(this.db).run(planFor(source, waiting?.snapshot ?? current));
    // Older readings that nobody loaded are replaced by this one.
    if (waiting) await this.db.update(readings).set({ loadedAt: new Date() }).where(and(eq(readings.id, waiting.id), isNull(readings.loadedAt)));
    return report;
  }

  /** An admin read KPM's circulars and the packages still follow them (or were corrected by hand). */
  async packagesChecked() {
    const now = new Date();
    await this.db.insert(readings).values({ source: 'kpm', status: 'done', startedAt: now, finishedAt: now, loadedAt: now });
  }

  /** A reading cut off when the service stopped would otherwise stay "running" and block the next one. */
  async clearStopped() {
    await this.db.update(readings).set({ status: 'failed', error: 'stopped', finishedAt: new Date() }).where(inArray(readings.status, ['running']));
  }

  /** Reads the portal when a new session is expected and it is time to look. */
  async readWhenDue(now = new Date()): Promise<boolean> {
    const current = await this.current();
    const newest = (await this.waiting(current))?.snapshot ?? current;
    if (!shouldRead(newest.session, await this.last('kv'), now)) return false;
    await (await this.start({ onlyNewSession: true })).finished;
    return true;
  }
}

const Source = z.enum(['kv', 'kpm']);

@Controller('admin/after-form3')
@Roles('admin')
export class AfterForm3Controller {
  constructor(private readonly data: AfterForm3) {}

  @Get()
  status() {
    return this.data.status();
  }

  @Post('kv/readings')
  @HttpCode(202)
  async read() {
    const { id } = await this.data.start();
    return { id };
  }

  @Post('kpm/checks')
  @HttpCode(204)
  async checked() {
    await this.data.packagesChecked();
  }

  @Post(':source/drafts')
  load(@Param('source', new ZodPipe(Source)) source: z.infer<typeof Source>) {
    return this.data.load(source);
  }
}

/** Looks a few times a day whether the portal is due, so each July's session is read without anyone asking. */
@Injectable()
export class YearlyAfterForm3 implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(YearlyAfterForm3.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly data: AfterForm3) {}

  async onApplicationBootstrap() {
    this.later(FIRST_CHECK_MS);
    await this.data.clearStopped().catch((e: unknown) => this.log.warn(`Could not tidy earlier readings: ${String(e)}`));
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
  }

  private later(ms: number) {
    this.timer = setTimeout(() => void this.check(), ms);
    this.timer.unref();
  }

  async check() {
    try {
      await this.data.readWhenDue();
    } catch (e) {
      this.log.warn(`Yearly look at the Kolej Vokasional portal did not finish: ${e instanceof Error ? e.message : String(e)}`);
    }
    this.later(CHECK_EVERY_MS);
  }
}

@Module({ controllers: [AfterForm3Controller], providers: [AfterForm3, KvPortal, YearlyAfterForm3] })
export class AfterForm3Module {}
