import {
  Body, Controller, Get, Inject, Injectable, Logger, Module, Param, ParseUUIDPipe, Put,
  type CallHandler, type ExecutionContext, type NestInterceptor, type OnApplicationBootstrap, type OnModuleDestroy,
} from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { DomainError } from '@edulaunch/ddd';
import { CurrentCaller, DRIZZLE, Public, Roles, ZodPipe, type Caller, type Database } from '@edulaunch/nest-kit';
import { and, asc, count, countDistinct, eq, exists, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { tap } from 'rxjs';
import { z } from 'zod';
import { env } from '../../config.js';
import * as schema from '../../infrastructure/db/schema.js';
import { keepsFacts, languageOf, translateProgrammeName, translateRequirement } from './rules.js';
import { waits } from './waiting.js';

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

  /**
   * Every official text of one programme (its name, then the sentences and headings of its current requirements, each
   * once, in the order they are read) with its other language, and how many programmes share it: correcting a
   * sentence corrects it for all of them.
   */
  async ofProgramme(programId: string) {
    const [programme] = await this.db.select({ name: programs.name }).from(programs).where(eq(programs.id, programId));
    if (!programme) throw new DomainError('not_found', 'No such programme');
    const lines = await this.db
      .select({ route: requirements.entryRoute, text: requirementConditions.officialText, section: requirementConditions.section })
      .from(requirementConditions)
      .innerJoin(requirements, eq(requirements.id, requirementConditions.requirementId))
      .where(and(eq(requirements.programId, programId), ne(requirements.reviewStatus, 'archived')))
      .orderBy(asc(requirements.entryRoute), asc(requirements.versionNo), asc(requirementConditions.part), asc(requirementConditions.orGroup), asc(requirementConditions.position));
    const texts = new Map<string, { part: 'name' | 'sentence' | 'heading'; route: string | null }>([[programme.name, { part: 'name', route: null }]]);
    for (const l of lines) if (l.text?.trim() && !texts.has(l.text)) texts.set(l.text, { part: 'sentence', route: l.route });
    for (const l of lines) if (l.section?.trim() && !texts.has(l.section)) texts.set(l.section, { part: 'heading', route: l.route });

    const sources = [...texts.keys()];
    const use = (column: typeof requirementConditions.officialText | typeof requirementConditions.section) =>
      this.db
        .select({ text: column, n: countDistinct(requirements.programId) })
        .from(requirementConditions)
        .innerJoin(requirements, eq(requirements.id, requirementConditions.requirementId))
        .where(and(inArray(column, sources), ne(requirements.reviewStatus, 'archived')))
        .groupBy(column);
    const [rows, bySentence, byHeading, byName] = await Promise.all([
      this.db.select().from(translations).where(inArray(translations.source, sources)),
      use(requirementConditions.officialText),
      use(requirementConditions.section),
      this.db.select({ n: count() }).from(programs).where(eq(programs.name, programme.name)),
    ]);
    const row = new Map(rows.map((r) => [r.source, r]));
    const used = { name: new Map([[programme.name, byName[0]?.n ?? 1]]), sentence: new Map(bySentence.map((u) => [u.text, u.n])), heading: new Map(byHeading.map((u) => [u.text, u.n])) };
    return sources.map((source) => {
      const { part, route } = texts.get(source)!;
      const r = row.get(source);
      return {
        // Null for a moment after a change, until the next sync gives the text its row.
        id: r?.id ?? null,
        part,
        route,
        source,
        sourceLanguage: r?.sourceLanguage ?? languageOf(source),
        translated: r?.translated ?? null,
        method: r?.method ?? null,
        status: r?.status ?? ('missing' as const),
        waiting: r ? waits(r) : true,
        usedBy: (used[part] as Map<string | null, number>).get(source) ?? 1,
      };
    });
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
  @Get('admin/programmes/:id/translations')
  ofProgramme(@Param('id', ParseUUIDPipe) id: string) {
    return this.translations.ofProgramme(id);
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
