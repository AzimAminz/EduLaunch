import {
  Body, Controller, Get, Inject, Injectable, Logger, Module, Param, ParseUUIDPipe, Put, Query,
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
import { keepsFacts, languageOf, translateProgrammeName, translateRequirement } from './rules.js';

const { programs, requirementConditions, requirements, subjects, translations } = schema;
type Kind = (typeof translations.$inferSelect)['kind'];

/** When the model is not running, texts it should translate wait, and are tried again this often. */
const RETRY_MS = 10 * 60_000;

const PROMPT: Record<Kind, (from: string, to: string) => string> = {
  programme_name: (from, to) => `Translate this Malaysian university programme name from ${from} to ${to}, the way Malaysian universities write it.`,
  requirement: (from, to) => `Translate this official university entry requirement from ${from} to ${to}.`,
};
const LANGUAGE = { ms: 'Malay', en: 'English' } as const;
const other = (l: 'ms' | 'en') => (l === 'ms' ? 'en' : 'ms');

/** The free model on this machine (llama.cpp's llama-server, OpenAI-compatible). Only public catalogue text is sent. */
@Injectable()
export class LocalTranslator {
  async translate(kind: Kind, text: string, from: 'ms' | 'en'): Promise<string> {
    const to = LANGUAGE[other(from)];
    try {
      const res = await fetch(`${env.LLM_URL.replace(/\/$/, '')}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          temperature: 0,
          max_tokens: 700,
          messages: [
            { role: 'system', content: `${PROMPT[kind](LANGUAGE[from], to)} Keep every number, grade, abbreviation and name in brackets exactly as written. Add nothing and leave nothing out. Answer with the ${to} text only, on one line.` },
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
  private translating = false;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database<typeof schema>,
    private readonly model: LocalTranslator,
  ) {}

  /** What students may see: translations for published programmes and requirements only. */
  published() {
    const published = or(
      exists(this.db.select({ x: sql`1` }).from(programs).where(and(eq(programs.name, translations.source), eq(programs.publishStatus, 'published')))),
      inArray(translations.source, this.publishedSentences()),
    );
    return this.db
      .select({ source: translations.source, sourceLanguage: translations.sourceLanguage, translated: translations.translated })
      .from(translations)
      .where(and(eq(translations.status, 'approved'), isNotNull(translations.translated), published));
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
      const sourceLanguage = languageOf(source);
      // The glossary reads BM; a source in English goes to the model.
      const translated = sourceLanguage === 'en' ? null : kind === 'programme_name' ? translateProgrammeName(source) : translateRequirement(source, subjectNames);
      const values = translated ? ({ sourceLanguage, translated, method: 'rules', status: 'approved' } as const) : ({ sourceLanguage, translated: null, method: null, status: 'missing' } as const);
      if (!row) fresh.push({ kind, source, ...values });
      else if (row.translated !== values.translated || row.sourceLanguage !== sourceLanguage) {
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
      q.q ? or(ilike(translations.source, `%${q.q}%`), ilike(translations.translated, `%${q.q}%`)) : undefined,
    ];
    const where = and(...filters);
    const [items, [total], counts] = await Promise.all([
      this.db
        .select({ id: translations.id, kind: translations.kind, source: translations.source, sourceLanguage: translations.sourceLanguage, translated: translations.translated, method: translations.method, status: translations.status })
        .from(translations)
        .where(where)
        // Text still without a translation comes first.
        .orderBy(sql`array_position(array['pending','missing','rejected','approved'], ${translations.status}::text)`, asc(translations.kind), asc(translations.source))
        .limit(q.pageSize)
        .offset((q.page - 1) * q.pageSize),
      this.db.select({ value: count() }).from(translations).where(where),
      this.db.select({ status: translations.status, value: count() }).from(translations).groupBy(translations.status),
    ]);
    const of = (s: string) => counts.find((c) => c.status === s)?.value ?? 0;
    return { items, total: total?.value ?? 0, page: q.page, pageSize: q.pageSize, counts: { missing: of('missing'), pending: of('pending'), approved: of('approved'), rejected: of('rejected') } };
  }

  /**
   * Translates what the rules could not, one text after another, with the model on this machine. A translation is kept
   * only when every number, grade and acronym survived; otherwise the text stays as the source wrote it. Returns how many
   * still wait (the model is not running).
   */
  async translateMissing(): Promise<number> {
    if (this.translating) return 0;
    this.translating = true;
    try {
      const rows = await this.db.select().from(translations).where(eq(translations.status, 'missing')).orderBy(asc(translations.kind), asc(translations.source));
      for (const [i, row] of rows.entries()) {
        let translated: string;
        try {
          translated = await this.model.translate(row.kind, row.source, row.sourceLanguage);
        } catch (e) {
          this.log.warn(`${rows.length - i} texts wait for a translation: ${e instanceof Error ? e.message : String(e)}`);
          return rows.length - i;
        }
        const ok = keepsFacts(row.source, translated, row.sourceLanguage);
        await this.db
          .update(translations)
          .set(ok ? { translated, method: 'ai', status: 'approved', updatedAt: new Date() } : { status: 'rejected', method: 'ai', updatedAt: new Date() })
          .where(and(eq(translations.id, row.id), eq(translations.status, 'missing')));
      }
      if (rows.length) this.log.log(`Translations: ${rows.length} read by the local model`);
      return 0;
    } finally {
      this.translating = false;
    }
  }

  async decide(caller: Caller, id: string, body: z.infer<typeof DecideBody>) {
    const [row] = await this.db.select().from(translations).where(eq(translations.id, id));
    if (!row) throw new DomainError('not_found', 'No such translation');
    if (body.action === 'reset') {
      // Back to what the rules say (or to "missing").
      await this.db.update(translations).set({ translated: null, method: null, status: 'missing', decidedBy: null, decidedAt: null, updatedAt: new Date() }).where(eq(translations.id, id));
      await this.sync();
      return { ok: true };
    }
    if (body.action === 'approve' && !row.translated) throw new DomainError('no_text', 'There is no translation to show');
    const change = body.action === 'edit' ? ({ translated: body.translated, method: 'admin', status: 'approved' } as const) : ({ status: body.action === 'approve' ? 'approved' : 'rejected', method: row.method === 'rules' ? 'admin' : row.method } as const);
    await this.db.update(translations).set({ ...change, decidedBy: caller.userId, decidedAt: new Date(), updatedAt: new Date() }).where(eq(translations.id, id));
    return { ok: true };
  }
}

/** Keeps the table up to date, with nothing for an admin to press: at start-up, and shortly after any change to the catalogue (an import is many writes). */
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
      this.refresh().catch((e: unknown) => this.log.warn(`Translations were not updated: ${e instanceof Error ? e.message : String(e)}`));
    }, ms);
    this.timer.unref();
  }

  private async refresh() {
    await this.translations.sync();
    if ((await this.translations.translateMissing()) > 0) this.later(RETRY_MS);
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
  z.object({ action: z.literal('edit'), translated: z.string().trim().min(2).max(3000) }),
]);

@Controller()
export class TranslationsController {
  constructor(private readonly translations: Translations) {}

  /** Official text → the other language, for readers of that language. */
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
