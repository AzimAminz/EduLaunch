import {
  Body, Controller, Get, HttpCode, Inject, Injectable, Logger, Module, Param, ParseUUIDPipe, Post, Put,
  type CallHandler, type ExecutionContext, type NestInterceptor, type OnApplicationBootstrap, type OnModuleDestroy,
} from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { DomainError } from '@edulaunch/ddd';
import { CurrentCaller, DRIZZLE, Public, Roles, ZodPipe, type Caller, type Database } from '@edulaunch/nest-kit';
import { and, asc, countDistinct, eq, exists, inArray, isNotNull, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { tap } from 'rxjs';
import { z } from 'zod';
import { env } from '../../config.js';
import * as schema from '../../infrastructure/db/schema.js';
import { translateCareer } from './careers.js';
import { byLine, nearestPairs, type Pair } from './examples.js';
import { everyLine, isInstitutionName, keepsFacts, languageOf, sameInBoth, translateProgrammeName, translateRequirement } from './rules.js';
import { tidyStoredTexts } from './stored-texts.js';
import { waits } from './waiting.js';

const { mascoOccupations, programs, requirementConditions, requirements, subjects, translations } = schema;
type Kind = (typeof translations.$inferSelect)['kind'];

/** When the model is not running, texts it should translate wait, and are tried again this often. */
const RETRY_MS = 10 * 60_000;
/** Read this many at a time, so new texts of an earlier kind do not wait for the whole list. */
const BATCH = 25;
/** A 7B model on a laptop without a fast GPU writes about two words a second. */
const ANSWER_MS = 180_000;

/** Indonesian words the model sometimes writes for Malay ones (jurutera, pengurus, kualiti…). */
const INDONESIAN = /\b(?:insinyur|pengembang|merek|mobil|disertifikasi|akademikus|manajer|manajemen|kualitas|karyawan|teknisi|perusahaan|universitas|fakultas|aktivitas|mahasiswa|konsumen|jaringan|keuangan|perangkat lunak|desainer|ilmuwan data|spesialis|produsen|analis)\b/i;

/** The model is running but did not finish in time. */
class TooSlow extends DomainError {}

const PROMPT: Record<Kind, (from: string, to: string) => string> = {
  programme_name: (from, to) => `Translate this Malaysian university programme name from ${from} to ${to}, the way Malaysian universities write it.`,
  requirement: (from, to) => `Translate this official university entry requirement from ${from} to ${to}.`,
  career: (from, to) => `Translate this job title or line of work from ${from} to ${to}, the way Malaysian job lists write it.`,
  detail: (from, to) => `Translate this official note about a university programme from ${from} to ${to}.`,
};
const LANGUAGE = { ms: 'Malay', en: 'English' } as const;
const other = (l: 'ms' | 'en') => (l === 'ms' ? 'en' : 'ms');

/** The free model on this machine (llama.cpp's llama-server, OpenAI-compatible). Only public catalogue text is sent. */
@Injectable()
export class LocalTranslator {
  async translate(kind: Kind, text: string, from: 'ms' | 'en', examples: readonly Pair[] = []): Promise<string> {
    const to = LANGUAGE[other(from)];
    try {
      const res = await fetch(`${env.LLM_URL.replace(/\/$/, '')}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          temperature: 0,
          max_tokens: 700,
          messages: [
            { role: 'system', content: `${PROMPT[kind](LANGUAGE[from], to)} Keep every number, grade, abbreviation and name in brackets exactly as written. Add nothing and leave nothing out. Answer with the ${to} text only, on one line.${to === 'Malay' ? ' Write Malaysian Malay as Malaysian universities use it, never Indonesian words (temu duga, not wawancara; kemasukan, not penerimaan).' : ''}` },
            ...examples.flatMap((x) => [{ role: 'user', content: x[from] }, { role: 'assistant', content: x[other(from)] }]),
            { role: 'user', content: text },
          ],
        }),
        signal: AbortSignal.timeout(ANSWER_MS),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const body = (await res.json()) as { choices: Array<{ message: { content: string } }> };
      return body.choices[0]!.message.content.trim();
    } catch (e) {
      if (e instanceof Error && e.name === 'TimeoutError') throw new TooSlow('model_slow', 'The local text model took too long');
      throw new DomainError('model_unavailable', `The local text model did not answer: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

@Injectable()
export class Translations {
  private readonly log = new Logger(Translations.name);
  private translating = false;
  /** Admins waiting for a suggestion now; the background run lets them go first, as the model reads one text at a time well. */
  private asking = 0;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database<typeof schema>,
    private readonly model: LocalTranslator,
  ) {}

  /** What students may see: translations for published programmes and requirements only. */
  published() {
    const published = or(
      exists(this.db.select({ x: sql`1` }).from(programs).where(and(eq(programs.name, translations.source), eq(programs.publishStatus, 'published')))),
      inArray(translations.source, this.publishedSentences()),
      inArray(translations.source, sql`(select unnest(${programs.careers} || array[${programs.fees}, ${programs.note}]) from ${programs} where ${programs.publishStatus} = 'published')`),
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
   * Gives every programme name, career, note, fee text, requirement sentence and section heading in use a row. The rules fill what they can;
   * the rest is "missing". Rows an admin or the model wrote are left alone; rules rows follow the current glossary.
   */
  async sync(): Promise<{ added: number; updated: number }> {
    const [programmes, texts, sections, known, rows, titles] = await Promise.all([
      this.db.select({ name: programs.name, careers: programs.careers, fees: programs.fees, note: programs.note, pending: programs.pendingChanges }).from(programs),
      this.db.selectDistinct({ text: requirementConditions.officialText }).from(requirementConditions).where(isNotNull(requirementConditions.officialText)),
      this.db.selectDistinct({ text: requirementConditions.section }).from(requirementConditions).where(isNotNull(requirementConditions.section)),
      this.db.select({ name: subjects.name, nameEn: subjects.nameEn }).from(subjects).where(isNotNull(subjects.nameEn)),
      this.db.select().from(translations),
      this.titles(),
    ]);
    const title = { ms: new Map(titles.map((x) => [x.ms.toLowerCase(), x.en])), en: new Map(titles.map((x) => [x.en.toLowerCase(), x.ms])) };
    const subjectNames = new Map(known.map((s) => [s.name.toLowerCase(), s.nameEn!]));
    const wanted = new Map<string, Kind>();
    for (const r of [...texts, ...sections]) if (r.text?.trim()) wanted.set(r.text, 'requirement');
    // A change not published yet is translated too, so the admin can check it first.
    for (const p of programmes.flatMap((x) => [x, ...(x.pending ? [x.pending as Partial<typeof x>] : [])])) {
      for (const c of p.careers ?? []) if (c.trim()) wanted.set(c, 'career');
      for (const d of [p.fees, p.note]) if (d?.trim()) wanted.set(d, 'detail');
      if (p.name) wanted.set(p.name, 'programme_name');
    }

    const existing = new Map(rows.map((r) => [r.source, r]));
    const fresh: Array<typeof translations.$inferInsert> = [];
    let updated = 0;
    for (const [source, kind] of wanted) {
      const row = existing.get(source);
      // What the model wrote, or the checks refused, gives way once the glossary can read the text.
      const byModel = row?.method === 'ai' && !row.decidedBy;
      if (row && row.method !== 'rules' && row.status !== 'missing' && !byModel) continue;
      const key = source.trim().toLowerCase();
      const official = kind === 'career' ? (title.ms.get(key) ?? title.en.get(key) ?? null) : null;
      const guess = official ? (title.ms.has(key) ? 'ms' : 'en') : languageOf(source);
      // MASCO's official titles for careers; the glossary reads BM, also BM with a long English name in it.
      const translated = official ?? (kind === 'career' ? translateCareer(source) : kind === 'programme_name' ? translateProgrammeName(source) : everyLine(source, (line) => translateRequirement(line, subjectNames)));
      const sourceLanguage = translated && !official ? 'ms' : guess;
      const values = translated ? ({ sourceLanguage, translated, method: 'rules', status: 'approved' } as const) : ({ sourceLanguage, translated: null, method: null, status: 'missing' } as const);
      if (byModel && !translated) continue;
      if (!row) fresh.push({ kind, source, ...values });
      else if (row.translated !== values.translated || row.method !== values.method || row.sourceLanguage !== sourceLanguage) {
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
   * Every official text of one programme (its name, fees, note and careers, then the sentences and headings of its current requirements, each
   * once, in the order they are read) with its other language, and how many programmes share it: correcting a
   * sentence corrects it for all of them.
   */
  async ofProgramme(programId: string) {
    const [programme] = await this.db
      .select({ name: programs.name, careers: programs.careers, fees: programs.fees, note: programs.note, pending: programs.pendingChanges })
      .from(programs)
      .where(eq(programs.id, programId));
    if (!programme) throw new DomainError('not_found', 'No such programme');
    const lines = await this.db
      .select({ route: requirements.entryRoute, text: requirementConditions.officialText, section: requirementConditions.section })
      .from(requirementConditions)
      .innerJoin(requirements, eq(requirements.id, requirementConditions.requirementId))
      .where(and(eq(requirements.programId, programId), ne(requirements.reviewStatus, 'archived')))
      .orderBy(asc(requirements.entryRoute), asc(requirements.versionNo), asc(requirementConditions.part), asc(requirementConditions.orGroup), asc(requirementConditions.position));
    type Part = 'name' | 'career' | 'fees' | 'note' | 'sentence' | 'heading';
    const texts = new Map<string, { part: Part; route: string | null }>();
    const add = (part: Part, text: string | null | undefined) => text?.trim() && !texts.has(text) && texts.set(text, { part, route: null });
    for (const p of [programme, (programme.pending ?? {}) as Partial<typeof programme>]) {
      add('name', p.name);
      add('fees', p.fees);
      add('note', p.note);
      for (const c of p.careers ?? []) add('career', c);
    }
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
    const usedIn = (texts: SQL) => this.db.execute<{ text: string; n: number }>(sql`select x as text, count(distinct ${programs.id})::int as n from ${programs}, unnest(${texts}) x where ${inArray(sql`x`, sources)} group by x`);
    const [rows, bySentence, byHeading, byDetail] = await Promise.all([
      this.db.select().from(translations).where(inArray(translations.source, sources)),
      use(requirementConditions.officialText),
      use(requirementConditions.section),
      usedIn(sql`${programs.careers} || array[${programs.name}, ${programs.fees}, ${programs.note}]`),
    ]);
    const row = new Map(rows.map((r) => [r.source, r]));
    const sentences = new Map(bySentence.map((u) => [u.text, u.n]));
    const headings = new Map(byHeading.map((u) => [u.text, u.n]));
    const details = new Map([...byDetail].map((u) => [u.text, u.n]));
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
        usedBy: (part === 'sentence' ? sentences : part === 'heading' ? headings : details).get(source) ?? 1,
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
      // What most pages show comes first; the long list of careers is last.
      const order = sql`array_position(array['programme_name', 'requirement', 'detail', 'career'], ${translations.kind})`;
      const next = (skip: string[]) =>
        this.db
          .select()
          .from(translations)
          .where(and(eq(translations.status, 'missing'), skip.length ? notInArray(translations.id, skip) : undefined))
          .orderBy(order, asc(translations.source))
          .limit(BATCH);
      // Texts the model was too slow for: left for the next round, so one long note never holds up the rest.
      const slow: string[] = [];
      let read = 0;
      let inARow = 0;
      for (let rows = await next(slow); rows.length; rows = await next(slow)) {
        const known = await this.known();
        for (const row of rows) {
          let result: { sourceLanguage: 'ms' | 'en'; translated: string | null };
          try {
            result = await this.read(row, known(row.kind));
            inARow = 0;
          } catch (e) {
            if (e instanceof TooSlow && ++inARow < 3) {
              slow.push(row.id);
              continue;
            }
            this.log.warn(`Texts wait for a translation: ${e instanceof Error ? e.message : String(e)}`);
            return Math.max(1, slow.length);
          }
          await this.db
            .update(translations)
            .set({ ...result, status: result.translated ? 'approved' : 'rejected', method: 'ai', updatedAt: new Date() })
            .where(and(eq(translations.id, row.id), eq(translations.status, 'missing')));
          read++;
        }
      }
      if (read) this.log.log(`Translations: ${read} read by the local model`);
      return slow.length;
    } finally {
      this.translating = false;
    }
  }

  /** The translations already in use, by kind: exact ones to reuse in a longer text, and examples for the model. */
  private async known() {
    const [titles, inUse] = await Promise.all([
      this.titles(),
      this.db.select().from(translations).where(and(eq(translations.status, 'approved'), isNotNull(translations.translated))),
    ]);
    const pairs = new Map<Kind, Pair[]>();
    return (kind: Kind) => {
      const own = pairs.get(kind);
      if (own) return own;
      const list = [
        // Admin corrections first: they win when two examples are equally close.
        ...inUse
          .filter((x) => x.kind === kind && x.source !== x.translated)
          .sort((a, b) => Number(b.method === 'admin') - Number(a.method === 'admin'))
          .map((x) => (x.sourceLanguage === 'ms' ? { ms: x.source, en: x.translated! } : { ms: x.translated!, en: x.source })),
        ...(kind === 'career' || kind === 'detail' ? titles : []),
      ];
      const lines = kind === 'career' ? list : byLine(list);
      pairs.set(kind, lines);
      return lines;
    };
  }

  /** One text read by the model, paragraph by paragraph. `translated` is null when a number, grade or acronym was lost. */
  async read(row: { kind: Kind; source: string; sourceLanguage: 'ms' | 'en' }, known: readonly Pair[], { modelOnly = false } = {}) {
    const one = async (text: string, from: 'ms' | 'en') => {
      while (!modelOnly && this.asking > 0) await new Promise((r) => setTimeout(r, 500));
      return (await this.model.translate(row.kind, text, from, nearestPairs(text, from, known))).trim();
    };
    const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    if (row.kind === 'career') {
      // Job titles are too short to tell the language of. One that comes back unchanged is tried the other way; unchanged
      // both ways, it is the same in both languages ("Animator 3D").
      let from = row.sourceLanguage;
      let out = await one(row.source, from);
      if (same(out, row.source)) out = await one(row.source, (from = other(from)));
      const kept = same(out, row.source) || (keepsFacts(row.source, out, from) && !(from === 'en' && INDONESIAN.test(out)));
      return { sourceLanguage: same(out, row.source) ? row.sourceLanguage : from, translated: kept ? out : null };
    }
    const lines: string[] = [];
    let asWritten = 0;
    for (const line of row.source.split('\n')) {
      const [, mark = '', text = ''] = /^([•-] )?(.*)$/.exec(line.trim())!;
      // A line the glossary or the official job titles already know needs no model.
      const sure = !text ? '' : isInstitutionName(text) ? text : !modelOnly && row.sourceLanguage === 'ms' ? (translateRequirement(text) ?? translateCareer(text) ?? known.find((p) => same(p.ms, text))?.en) : undefined;
      const out = sure ?? (await one(text, row.sourceLanguage));
      const kept = sure !== undefined || (keepsFacts(text, out, row.sourceLanguage) && !(row.sourceLanguage === 'en' && INDONESIAN.test(out))) || (same(out, text) && sameInBoth(text));
      if (!kept) asWritten++;
      lines.push(mark + (kept ? out : text));
    }
    // In a long list, a line the checks refuse stays as the source wrote it; too many of them and the whole text does.
    if (asWritten > lines.filter(Boolean).length / 4) return { sourceLanguage: row.sourceLanguage, translated: null };
    return { sourceLanguage: row.sourceLanguage, translated: lines.join('\n') };
  }

  tidyStored = () => tidyStoredTexts(this.db);

  /**
   * One text in the other language, for an admin filling both languages of a form, either way (BM to English or
   * English to BM), always read by the model on this machine. The official job titles, the glossary's pairs and the
   * admins' own corrections go with it as examples, so its wording follows ours. Nothing is stored; the admin checks
   * it and saves. Null when a number, grade or acronym was lost.
   */
  async suggest(kind: Kind, text: string, from: 'ms' | 'en'): Promise<{ from: 'ms' | 'en'; translated: string | null }> {
    this.asking++;
    try {
      const known = await this.known();
      const out = await this.read({ kind, source: text.trim(), sourceLanguage: from }, known(kind), { modelOnly: true });
      return { from: out.sourceLanguage, translated: out.translated };
    } finally {
      this.asking--;
    }
  }

  /**
   * Keeps what an admin wrote (or checked) for the other language of a form's texts, as their own wording: the
   * automatic runs leave it alone from then on. The same text in another programme reads the same.
   */
  async keep(caller: Caller, items: z.infer<typeof KeepBody>['items']) {
    const now = new Date();
    for (const x of items) {
      const values = { kind: x.kind, sourceLanguage: x.sourceLanguage, translated: x.translated, method: 'admin', status: 'approved', decidedBy: caller.userId, decidedAt: now } as const;
      await this.db
        .insert(translations)
        .values({ source: x.source, ...values })
        .onConflictDoUpdate({ target: translations.source, set: { ...values, updatedAt: now } });
    }
    return { kept: items.length };
  }

  /** MASCO's job titles, official in both languages. */
  private async titles(): Promise<Pair[]> {
    return (await this.db.select({ ms: mascoOccupations.title, en: mascoOccupations.titleEn }).from(mascoOccupations).where(isNotNull(mascoOccupations.titleEn))) as Pair[];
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

  async onApplicationBootstrap() {
    const tidied = await this.translations.tidyStored();
    if (tidied) this.log.log(`Official texts: ${tidied} repaired`);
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

const KindSchema = z.enum(['programme_name', 'requirement', 'career', 'detail']);
const SuggestBody = z.object({ kind: KindSchema, text: z.string().trim().min(1).max(3000), from: z.enum(['ms', 'en']) });
const KeepBody = z.object({
  items: z.array(z.object({ kind: KindSchema, source: z.string().trim().min(1).max(3000), sourceLanguage: z.enum(['ms', 'en']), translated: z.string().trim().min(1).max(3000) })).max(60),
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
  @Get('admin/programmes/:id/translations')
  ofProgramme(@Param('id', ParseUUIDPipe) id: string) {
    return this.translations.ofProgramme(id);
  }

  /** A suggestion for the other language of one text a form holds (nothing is stored). */
  @Roles('admin')
  @Post('admin/translations/suggest')
  @HttpCode(200)
  suggest(@Body(new ZodPipe(SuggestBody)) body: z.infer<typeof SuggestBody>) {
    return this.translations.suggest(body.kind, body.text, body.from);
  }

  /** The other language of a form's texts, as the admin wrote or checked it. */
  @Roles('admin')
  @Put('admin/translations')
  keep(@CurrentCaller() caller: Caller, @Body(new ZodPipe(KeepBody)) body: z.infer<typeof KeepBody>) {
    return this.translations.keep(caller, body.items);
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
