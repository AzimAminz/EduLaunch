import { Body, Controller, Get, Inject, Injectable, Logger, Module, Param, Post, Put } from '@nestjs/common';
import { DomainError } from '@edulaunch/ddd';
import { CurrentCaller, DRIZZLE, Roles, ZodPipe, type Caller, type Database } from '@edulaunch/nest-kit';
import { and, eq, inArray, like, notExists, sql } from 'drizzle-orm';
import { resolve } from 'node:path';
import { z } from 'zod';
import { env } from '../../config.js';
import * as schema from '../../infrastructure/db/schema.js';
import { candidateText, fieldQuery, rank } from './ranking.js';

const { careerDrafts, mascoOccupations, mascoOccupationNecs, mascoUnitGroups, necFields, programs } = schema;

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
    if (!codes.length) return { fields: [] };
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
      fields: codes.map((code) => ({
        necCode: code,
        necName: names.find((n) => n.code === code)?.name ?? null,
        isGap: gaps.includes(code),
        programmes: progs.filter((p) => p.necCode === code).map((p) => ({ id: p.id, name: p.name })),
        drafts: drafts.filter((d) => d.necCode === code).sort((a, b) => b.score - a.score),
      })),
    };
  }

  /**
   * Ranks the occupations of the nearest narrow field (same first three digits, else the broad field) for every
   * field with a gap. Pending drafts are replaced; approved and rejected ones are kept as decided.
   */
  async prepare() {
    const codes = (await gapNecs(this.db)).map((g) => g.code!);
    let proposed = 0;
    for (const nec of codes) {
      const [field] = await this.db.select().from(necFields).where(eq(necFields.code, nec));
      const progs = await this.db.select({ name: programs.name, careers: programs.careers }).from(programs).where(eq(programs.necCode, nec));
      let candidates = await this.candidates(`${nec.slice(0, 3)}%`);
      if (!candidates.length) candidates = await this.candidates(`${nec.slice(0, 2)}%`);
      if (!candidates.length) continue;
      const scores = await this.embedder.similarity(fieldQuery(field?.name ?? nec, progs), candidates.map(candidateText));
      const decided = await this.db.select({ code: careerDrafts.occupationCode }).from(careerDrafts).where(and(eq(careerDrafts.necCode, nec), sql`${careerDrafts.status} <> 'pending'`));
      const skip = new Set(decided.map((d) => d.code));
      const top = rank(candidates.filter((c) => !skip.has(c.code)), scores.filter((_, i) => !skip.has(candidates[i]!.code)));
      await this.db.transaction(async (tx) => {
        await tx.delete(careerDrafts).where(and(eq(careerDrafts.necCode, nec), eq(careerDrafts.status, 'pending')));
        if (top.length) await tx.insert(careerDrafts).values(top.map((c) => ({ necCode: nec, occupationCode: c.code, score: c.score })));
      });
      proposed += top.length;
    }
    return { fields: codes.length, proposed };
  }

  async decide(caller: Caller, necCode: string, occupationCode: string, status: 'approved' | 'rejected' | 'pending') {
    const done = await this.db
      .update(careerDrafts)
      .set({ status, decidedBy: status === 'pending' ? null : caller.userId, decidedAt: status === 'pending' ? null : new Date() })
      .where(and(eq(careerDrafts.necCode, necCode), eq(careerDrafts.occupationCode, occupationCode)))
      .returning({ status: careerDrafts.status });
    if (!done.length) throw new DomainError('not_found', 'No such draft');
    return done[0];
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

const DecideBody = z.object({ status: z.enum(['approved', 'rejected', 'pending']) });
const Nec = z.string().regex(/^\d{4}$/);
const Occupation = z.string().regex(/^\d{4}-\d{2}$/);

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

  @Put(':nec/:occupation')
  decide(
    @CurrentCaller() caller: Caller,
    @Param('nec', new ZodPipe(Nec)) nec: string,
    @Param('occupation', new ZodPipe(Occupation)) occupation: string,
    @Body(new ZodPipe(DecideBody)) body: z.infer<typeof DecideBody>,
  ) {
    return this.drafts.decide(caller, nec, occupation, body.status);
  }
}

@Module({ controllers: [CareerDraftsController], providers: [CareerDrafts, DraftEmbedder] })
export class CareerDraftsModule {}
