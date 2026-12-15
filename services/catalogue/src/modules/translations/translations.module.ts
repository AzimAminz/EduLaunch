import {
  Body, Controller, Get, Inject, Injectable, Logger, Module, Param, ParseUUIDPipe, Post, Put, Query,
  type CallHandler, type ExecutionContext, type NestInterceptor, type OnApplicationBootstrap, type OnModuleDestroy,
} from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { DomainError } from '@edulaunch/ddd';
import { CurrentCaller, DRIZZLE, Public, Roles, ZodPipe, type Caller, type Database } from '@edulaunch/nest-kit';
import { and, asc, count, eq, exists, ilike, inArray, isNotNull, or, sql, type SQL } from 'drizzle-orm';
import { tap } from 'rxjs';
import { z } from 'zod';
import { env } from '../../config.js';
import * as schema from '../../infrastructure/db/schema.js';
import { keepsFacts, translateProgrammeName, translateRequirement } from './rules.js';

const { programs, requirementConditions, requirements, subjects, translations } = schema;
type Kind = (typeof translations.$inferSelect)['kind'];

/** Texts sent to the model per request; each takes a few seconds, so an admin presses again for more. */
const PER_RUN = 10;

const PROMPT: Record<Kind, string> = {
  programme_name: 'Translate this Malaysian university programme name from Malay to English, the way Malaysian universities write it.',
  requirement: 'Translate this official university entry requirement from Malay to English.',
};

/** The free model on this machine (llama.cpp's llama-server, OpenAI-compatible). Only public catalogue text is sent. */
@Injectable()
export class LocalTranslator {
  async translate(kind: Kind, text: string): Promise<string> {
    try {
      const res = await fetch(`${env.LLM_URL.replace(/\/$/, '')}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          temperature: 0,
          max_tokens: 700,
          messages: [
            { role: 'system', content: `${PROMPT[kind]} Keep every number, grade, abbreviation and name in brackets exactly as written. Add nothing and leave nothing out. Answer with the English text only, on one line.` },
            { role: 'user', content: text },
          ],
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const body = (await res.json()) as { choices: Array<{ message: { content: string } }> };
      return body.choices[0]!.message.content.trim();
    } catch (e) {
      throw new DomainError('model_unavailable', `The local text model did not answer: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

@Injectable()
export class Translations {
  private readonly log = new Logger(Translations.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database<typeof schema>,
    private readonly model: LocalTranslator,
  ) {}

  /** What students may see: approved English for published programmes and requirements only. */
  published() {
    const published = or(
      exists(this.db.select({ x: sql`1` }).from(programs).where(and(eq(programs.name, translations.source), eq(programs.publishStatus, 'published')))),
      inArray(translations.source, this.publishedSentences()),
    );
    return this.db
      .select({ source: translations.source, english: translations.english })
      .from(translations)
      .where(and(eq(translations.status, 'approved'), isNotNull(translations.english), published));
  }

  private publishedSentences() {
    return sql`(select unnest(array[c.official_text, c.section]) from ${requirementConditions} c join ${requirements} r on r.id = c.requirement_id where r.review_status = 'published')`;
  }

  /**
   * Gives every programme name, requirement sentence and section heading in use a row. The rules fill what they can;
   * the rest is "missing". Rows an admin or the model wrote are left alone; rules rows follow the current glossary.
   */
  async sync(): Promise<{ added: number; updated: number }> {
    const [names, texts, sections, known, rows] = await Promise.all([
      this.db.selectDistinct({ text: programs.name }).from(programs),
      this.db.selectDistinct({ text: requirementConditions.officialText }).from(requirementConditions).where(isNotNull(requirementConditions.officialText)),
      this.db.selectDistinct({ text: requirementConditions.section }).from(requirementConditions).where(isNotNull(requirementConditions.section)),
      this.db.select({ name: subjects.name, nameEn: subjects.nameEn }).from(subjects).where(isNotNull(subjects.nameEn)),
      this.db.select().from(translations),
    ]);
    const subjectNames = new Map(known.map((s) => [s.name.toLowerCase(), s.nameEn!]));
    const wanted = new Map<string, Kind>();
    for (const r of [...texts, ...sections]) if (r.text?.trim()) wanted.set(r.text, 'requirement');
    for (const r of names) wanted.set(r.text, 'programme_name');

    const existing = new Map(rows.map((r) => [r.source, r]));
    const fresh: Array<typeof translations.$inferInsert> = [];
    let updated = 0;
    for (const [source, kind] of wanted) {
      const row = existing.get(source);
      if (row && row.method !== 'rules' && row.status !== 'missing') continue;
      const english = kind === 'programme_name' ? translateProgrammeName(source) : translateRequirement(source, subjectNames);
      const values = english ? ({ english, method: 'rules', status: 'approved' } as const) : ({ english: null, method: null, status: 'missing' } as const);
      if (!row) fresh.push({ kind, source, ...values });
      else if (row.english !== values.english) {
        await this.db.update(translations).set({ ...values, updatedAt: new Date() }).where(eq(translations.id, row.id));
        updated++;
      }
    }
    // Text no longer used anywhere goes too, unless an admin worked on it.
    const unused = rows.filter((r) => !wanted.has(r.source) && !r.decidedBy).map((r) => r.id);
    if (unused.length) await this.db.delete(translations).where(inArray(translations.id, unused));
    if (fresh.length) await this.db.insert(translations).values(fresh).onConflictDoNothing();
    if (fresh.length || updated) this.log.log(`Translations: ${fresh.length} new, ${updated} updated`);
    return { added: fresh.length, updated };
  }

  async list(q: { status?: 'missing' | 'pending' | 'approved' | 'rejected'; kind?: Kind; q?: string; page: number; pageSize: number }) {
    const filters: Array<SQL | undefined> = [
      q.status && eq(translations.status, q.status),
      q.kind && eq(translations.kind, q.kind),
      q.q ? or(ilike(translations.source, `%${q.q}%`), ilike(translations.english, `%${q.q}%`)) : undefined,
    ];
    const where = and(...filters);
    const [items, [total], counts] = await Promise.all([
      this.db
        .select({ id: translations.id, kind: translations.kind, source: translations.source, english: translations.english, method: translations.method, status: translations.status })
        .from(translations)
        .where(where)
        // Text waiting for an admin comes first.
        .orderBy(sql`array_position(array['pending','missing','rejected','approved'], ${translations.status}::text)`, asc(translations.kind), asc(translations.source))
        .limit(q.pageSize)
        .offset((q.page - 1) * q.pageSize),
      this.db.select({ value: count() }).from(translations).where(where),
      this.db.select({ status: translations.status, value: count() }).from(translations).groupBy(translations.status),
    ]);
    const of = (s: string) => counts.find((c) => c.status === s)?.value ?? 0;
    return { items, total: total?.value ?? 0, page: q.page, pageSize: q.pageSize, counts: { missing: of('missing'), pending: of('pending'), approved: of('approved'), rejected: of('rejected') } };
  }

  /** Asks the model for the next texts the rules could not read. A translation that changed a number or grade is dropped. */
  async propose() {
    await this.sync();
    const rows = await this.db.select().from(translations).where(eq(translations.status, 'missing')).orderBy(asc(translations.kind), asc(translations.source)).limit(PER_RUN);
    let proposed = 0;
    for (const row of rows) {
      const english = await this.model.translate(row.kind, row.source);
      const ok = keepsFacts(row.source, english);
      await this.db
        .update(translations)
        .set(ok ? { english, method: 'ai', status: 'pending', updatedAt: new Date() } : { status: 'rejected', method: 'ai', updatedAt: new Date() })
        .where(and(eq(translations.id, row.id), eq(translations.status, 'missing')));
      if (ok) proposed++;
    }
    const [left] = await this.db.select({ value: count() }).from(translations).where(eq(translations.status, 'missing'));
    return { read: rows.length, proposed, left: left?.value ?? 0 };
  }

  async decide(caller: Caller, id: string, body: z.infer<typeof DecideBody>) {
    const [row] = await this.db.select().from(translations).where(eq(translations.id, id));
    if (!row) throw new DomainError('not_found', 'No such translation');
    if (body.action === 'reset') {
      // Back to what the rules say (or to "missing").
      await this.db.update(translations).set({ english: null, method: null, status: 'missing', decidedBy: null, decidedAt: null, updatedAt: new Date() }).where(eq(translations.id, id));
      await this.sync();
      return { ok: true };
    }
    if (body.action === 'approve' && !row.english) throw new DomainError('no_text', 'There is no English text to approve');
    const change = body.action === 'edit' ? ({ english: body.english, method: 'admin', status: 'approved' } as const) : ({ status: body.action === 'approve' ? 'approved' : 'rejected', method: row.method === 'rules' ? 'admin' : row.method } as const);
    await this.db.update(translations).set({ ...change, decidedBy: caller.userId, decidedAt: new Date(), updatedAt: new Date() }).where(eq(translations.id, id));
    return { ok: true };
  }
}

/** Keeps the table up to date: at start-up, and shortly after any change to the catalogue (an import is many writes). */
@Injectable()
export class TranslationSync implements NestInterceptor, OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(TranslationSync.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly translations: Translations) {}

  onApplicationBootstrap() {
    this.later(0);
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
  }

  intercept(context: ExecutionContext, next: CallHandler) {
    const method = context.switchToHttp().getRequest<{ method?: string } | undefined>()?.method;
    return next.handle().pipe(tap({ complete: () => method && method !== 'GET' && this.later(1500) }));
  }

  private later(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.translations.sync().catch((e: unknown) => this.log.warn(`Translations were not updated: ${e instanceof Error ? e.message : String(e)}`));
    }, ms);
    this.timer.unref();
  }
}

const ListQuery = z.object({
  status: z.enum(['missing', 'pending', 'approved', 'rejected']).optional(),
  kind: z.enum(['programme_name', 'requirement']).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
const DecideBody = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['approve', 'reject', 'reset']) }),
  z.object({ action: z.literal('edit'), english: z.string().trim().min(2).max(3000) }),
]);

@Controller()
export class TranslationsController {
  constructor(private readonly translations: Translations) {}

  /** BM text → English, for readers of the English pages. */
  @Public()
  @Get('translations')
  published() {
    return this.translations.published();
  }

  @Roles('admin')
  @Get('admin/translations')
  list(@Query(new ZodPipe(ListQuery)) q: z.infer<typeof ListQuery>) {
    return this.translations.list(q);
  }

  @Roles('admin')
  @Post('admin/translations/propose')
  propose() {
    return this.translations.propose();
  }

  @Roles('admin')
  @Put('admin/translations/:id')
  decide(@CurrentCaller() caller: Caller, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(DecideBody)) body: z.infer<typeof DecideBody>) {
    return this.translations.decide(caller, id, body);
  }
}

@Module({
  controllers: [TranslationsController],
  providers: [LocalTranslator, Translations, TranslationSync, { provide: APP_INTERCEPTOR, useExisting: TranslationSync }],
})
export class TranslationsModule {}
