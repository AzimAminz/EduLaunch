import { Body, Controller, Get, Inject, Injectable, Logger, Module, Param, Post, Put, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { DomainError } from '@edulaunch/ddd';
import { CurrentCaller, DRIZZLE, Roles, ZodPipe, type Caller, type Database } from '@edulaunch/nest-kit';
import { and, eq, inArray, like, ne, notExists, notInArray, sql } from 'drizzle-orm';
import { resolve } from 'node:path';
import { z } from 'zod';
import { env } from '../../config.js';
import * as schema from '../../infrastructure/db/schema.js';
import { candidateText, fieldQuery, rank, weeklyDue } from './ranking.js';

const { careerDrafts, jobRuns, mascoOccupations, mascoOccupationNecs, mascoUnitGroups, necFields, programs } = schema;

const JOB = 'career_drafts';
/** How often the service looks whether a week has passed; the first look waits for start-up to settle. */
const CHECK_EVERY_MS = 6 * 60 * 60_000;
const FIRST_CHECK_MS = 60_000;

type Pipeline = (texts: string[], options: { pooling: 'mean'; normalize: boolean }) => Promise<{ tolist(): number[][] }>;

/** The local multilingual text model (transformers.js), loaded on the first draft run and kept for the process. */
@Injectable()
export class DraftEmbedder {
  private readonly log = new Logger(DraftEmbedder.name);
  private loading: Promise<Pipeline> | null = null;

  /** Similarity of each passage to the query (cosine, as the vectors are normalised). */
  async similarity(query: string, passages: string[]): Promise<number[]> {
    const pipe = await this.pipeline();
    // E5 models expect these prefixes.
    const rows = (await pipe([`query: ${query}`, ...passages.map((p) => `passage: ${p}`)], { pooling: 'mean', normalize: true })).tolist();
    const [q, ...p] = rows;
    return p.map((v) => v.reduce((s, x, i) => s + x * q![i]!, 0));
  }

  private pipeline(): Promise<Pipeline> {
    this.loading ??= (async () => {
      const { env: hf, pipeline } = await import('@huggingface/transformers');
      hf.cacheDir = resolve(env.MODELS_DIR);
      this.log.log(`Loading text model ${env.EMBEDDING_MODEL} for career drafts`);
      return (await pipeline('feature-extraction', env.EMBEDDING_MODEL, { dtype: 'q8' })) as unknown as Pipeline;
    })().catch((e: unknown) => {
      this.loading = null;
      throw new DomainError('model_unavailable', `The text model could not be loaded: ${String(e)}`);
    });
    return this.loading;
  }
}

/** NEC fields used by programmes that eMASCO links no occupation to. */
const gapNecs = (db: Database<typeof schema>) =>
  db
    .selectDistinct({ code: programs.necCode })
    .from(programs)
    .where(and(sql`${programs.necCode} is not null`, notExists(db.select({ x: sql`1` }).from(mascoOccupationNecs).where(eq(mascoOccupationNecs.necCode, programs.necCode)))));

@Injectable()
export class CareerDrafts {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database<typeof schema>,
    private readonly embedder: DraftEmbedder,
  ) {}

  /** Each field with a gap (or with drafts), its programmes and the drafts with their status. */
  async list() {
    const gaps = (await gapNecs(this.db)).map((g) => g.code!);
    const drafted = await this.db.selectDistinct({ code: careerDrafts.necCode }).from(careerDrafts);
    const codes = [...new Set([...gaps, ...drafted.map((d) => d.code)])].sort();
    const checkedAt = await this.checkedAt();
    if (!codes.length) return { checkedAt, fields: [] };
    const [names, progs, drafts] = await Promise.all([
      this.db.select().from(necFields).where(inArray(necFields.code, codes)),
      this.db.select({ id: programs.id, name: programs.name, necCode: programs.necCode }).from(programs).where(inArray(programs.necCode, codes)),
      this.db
        .select({
          necCode: careerDrafts.necCode,
          occupationCode: careerDrafts.occupationCode,
          score: careerDrafts.score,
          status: careerDrafts.status,
          decidedAt: careerDrafts.decidedAt,
          title: mascoOccupations.title,
          titleEn: mascoOccupations.titleEn,
          unitTitle: mascoUnitGroups.title,
        })
        .from(careerDrafts)
        .innerJoin(mascoOccupations, eq(mascoOccupations.code, careerDrafts.occupationCode))
        .innerJoin(mascoUnitGroups, eq(mascoUnitGroups.code, mascoOccupations.unitCode))
        .where(inArray(careerDrafts.necCode, codes)),
    ]);
    return {
      checkedAt,
      fields: codes.map((code) => ({
        necCode: code,
        necName: names.find((n) => n.code === code)?.name ?? null,
        necNameMs: names.find((n) => n.code === code)?.nameMs ?? null,
        isGap: gaps.includes(code),
        programmes: progs.filter((p) => p.necCode === code).map((p) => ({ id: p.id, name: p.name })),
        drafts: drafts.filter((d) => d.necCode === code).sort((a, b) => b.score - a.score),
      })),
    };
  }

  /** When the search last finished. */
  async checkedAt(): Promise<Date | null> {
    const [run] = await this.db.select().from(jobRuns).where(eq(jobRuns.name, JOB));
    return run?.finishedAt ?? null;
  }

  /**
   * Ranks the occupations of the nearest narrow field (same first three digits, else the broad field) for every
   * field with a gap that no admin has decided yet. Decided fields are left as they are, so they never come back.
   */
  async prepare() {
    const decided = new Set((await this.db.selectDistinct({ code: careerDrafts.necCode }).from(careerDrafts).where(ne(careerDrafts.status, 'pending'))).map((d) => d.code));
    const codes = (await gapNecs(this.db)).map((g) => g.code!).filter((code) => !decided.has(code));
    let proposed = 0;
    for (const nec of codes) {
      const [field] = await this.db.select().from(necFields).where(eq(necFields.code, nec));
      const progs = await this.db.select({ name: programs.name, careers: programs.careers }).from(programs).where(eq(programs.necCode, nec));
      let candidates = await this.candidates(`${nec.slice(0, 3)}%`);
      if (!candidates.length) candidates = await this.candidates(`${nec.slice(0, 2)}%`);
      if (!candidates.length) continue;
      const scores = await this.embedder.similarity(fieldQuery(field?.name ?? nec, progs), candidates.map(candidateText));
      const top = rank(candidates, scores);
      await this.db.transaction(async (tx) => {
        await tx.delete(careerDrafts).where(and(eq(careerDrafts.necCode, nec), eq(careerDrafts.status, 'pending')));
        if (top.length) await tx.insert(careerDrafts).values(top.map((c) => ({ necCode: nec, occupationCode: c.code, score: c.score }))).onConflictDoNothing();
      });
      proposed += top.length;
    }
    const finishedAt = new Date();
    await this.db.insert(jobRuns).values({ name: JOB, finishedAt }).onConflictDoUpdate({ target: jobRuns.name, set: { finishedAt } });
    return { fields: codes.length, proposed };
  }

  /**
   * The admin's choice for one field: these occupations are shown to students and the others stay as proposals. None
   * chosen keeps the nearest field's careers. Either way the field is decided.
   */
  async choose(caller: Caller, necCode: string, chosen: string[]) {
    const rows = await this.db.select({ code: careerDrafts.occupationCode }).from(careerDrafts).where(eq(careerDrafts.necCode, necCode));
    const known = new Set(rows.map((r) => r.code));
    if (!rows.length || chosen.some((c) => !known.has(c))) throw new DomainError('not_found', 'No such proposal for this field');
    const field = eq(careerDrafts.necCode, necCode);
    const by = { decidedBy: caller.userId, decidedAt: new Date() };
    await this.db.transaction(async (tx) => {
      if (!chosen.length) {
        await tx.update(careerDrafts).set({ status: 'rejected', ...by }).where(field);
        return;
      }
      // One already chosen keeps who chose it and when.
      await tx.update(careerDrafts).set({ status: 'approved', ...by }).where(and(field, inArray(careerDrafts.occupationCode, chosen), ne(careerDrafts.status, 'approved')));
      await tx.update(careerDrafts).set({ status: 'pending', decidedBy: null, decidedAt: null }).where(and(field, notInArray(careerDrafts.occupationCode, chosen)));
    });
    return { chosen: chosen.length };
  }

  private candidates(pattern: string) {
    const codes = this.db.selectDistinct({ code: mascoOccupationNecs.occupationCode }).from(mascoOccupationNecs).where(like(mascoOccupationNecs.necCode, pattern));
    return this.db
      .select({ code: mascoOccupations.code, title: mascoOccupations.title, titleEn: mascoOccupations.titleEn })
      .from(mascoOccupations)
      .where(inArray(mascoOccupations.code, codes))
      .orderBy(mascoOccupations.code);
  }
}

const Nec = z.string().regex(/^\d{4}$/);
const ChooseBody = z.object({ chosen: z.array(z.string().regex(/^\d{4}-\d{2}$/)).max(50) });

@Controller('admin/career-drafts')
@Roles('admin')
export class CareerDraftsController {
  constructor(private readonly drafts: CareerDrafts) {}

  @Get()
  list() {
    return this.drafts.list();
  }

  @Post('prepare')
  prepare() {
    return this.drafts.prepare();
  }

  @Put(':nec')
  choose(@CurrentCaller() caller: Caller, @Param('nec', new ZodPipe(Nec)) nec: string, @Body(new ZodPipe(ChooseBody)) body: z.infer<typeof ChooseBody>) {
    return this.drafts.choose(caller, nec, body.chosen);
  }
}

/** Looks for careers once a week by itself, so a field new to the catalogue gets proposals without anyone asking. */
@Injectable()
export class WeeklyCareerDrafts implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(WeeklyCareerDrafts.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly drafts: CareerDrafts) {}

  onApplicationBootstrap() {
    this.later(FIRST_CHECK_MS);
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
  }

  private later(ms: number) {
    this.timer = setTimeout(() => void this.check(), ms);
    this.timer.unref();
  }

  /** A failed search is not recorded, so the next look tries again. */
  async check() {
    try {
      if (weeklyDue(await this.drafts.checkedAt(), new Date())) {
        const { fields, proposed } = await this.drafts.prepare();
        this.log.log(`Weekly career search: ${proposed} proposals for ${fields} fields`);
      }
    } catch (e) {
      this.log.warn(`Weekly career search did not finish: ${e instanceof Error ? e.message : String(e)}`);
    }
    this.later(CHECK_EVERY_MS);
  }
}

@Module({ controllers: [CareerDraftsController], providers: [CareerDrafts, DraftEmbedder, WeeklyCareerDrafts] })
export class CareerDraftsModule {}
