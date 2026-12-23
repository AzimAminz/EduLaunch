import { cacheLife, cacheTag } from 'next/cache';
import { ProgramDetail, ProgramSummary, PublishedRequirement } from '@edulaunch/contracts';
import { z } from 'zod';
import type { Locale } from '../i18n/locale';
import { filtersToQuery, type ProgrammeFilters } from './search-params';

// Server-side calls go straight to the gateway; the browser uses the /api rewrite instead.
const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://127.0.0.1:4000';

export class NotFoundError extends Error {}

async function get<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>> {
  const res = await fetch(`${GATEWAY_URL}/api/catalogue${path}`, { headers: { accept: 'application/json' } });
  if (res.status === 404) throw new NotFoundError(path);
  if (!res.ok) throw new Error(`Catalogue request failed (${res.status}) for ${path}`);
  return schema.parse(await res.json());
}

const Field = z.object({ id: z.uuid(), name: z.string(), nameEn: z.string().nullable() });
const Subject = z.object({
  id: z.uuid(),
  name: z.string(),
  nameEn: z.string().nullable(),
  aliases: z.array(z.string()).default([]),
  qualification: z.string(),
  category: z.string().nullable(),
  isMandatory: z.boolean(),
});
const Institution = z.object({ id: z.uuid(), name: z.string(), shortName: z.string().nullable(), type: z.string() });

export type Field = z.infer<typeof Field>;

export type Subject = z.infer<typeof Subject>;

/** Name in the reader's language; falls back to the Bahasa Melayu name when no translation exists. */
export function localName(item: { name: string; nameEn: string | null }, locale: Locale): string {
  return locale === 'en' && item.nameEn ? item.nameEn : item.name;
}

export const fieldName = (field: Field, locale: Locale) => localName(field, locale);

/**
 * NEC fields with `name` in the page's language: the Malay name on Malay pages (from ePanduan, or EduLaunch's
 * translation where ePanduan shows none), the official English name otherwise. `official` keeps the English name for
 * search and tooltips.
 */
export function localNec<T extends { name: string; nameMs?: string | null }>(list: readonly T[], locale: Locale): Array<T & { official: string }> {
  return list.map((n) => ({ ...n, name: locale === 'ms' && n.nameMs ? n.nameMs : n.name, official: n.name }));
}

/** Universities, fields and subjects change rarely, so they are cached for a few minutes (admins refresh the tag). */
export async function getReferenceData() {
  'use cache';
  cacheLife('minutes');
  cacheTag('catalogue-reference');
  const [institutions, fields, subjects, necFields] = await Promise.all([
    get('/institutions', z.array(Institution)),
    get('/fields', z.array(Field)),
    get('/subjects', z.array(Subject)),
    // Field names by NEC code; the page still works without them.
    get('/nec-fields', z.array(z.object({ code: z.string(), name: z.string(), nameMs: z.string().nullable().default(null), fieldId: z.string().nullable().default(null) }))).catch(() => []),
  ]);
  return { institutions, fields, subjects, necFields };
}

const CareersAnswer = z.object({
  match: z.enum(['exact', 'reviewed', 'narrow', 'none']),
  release: z.object({ edition: z.string(), source: z.string(), url: z.string(), retrievedAt: z.string() }).nullable(),
  groups: z.array(
    z.object({
      code: z.string(),
      title: z.string(),
      titleEn: z.string().nullable(),
      critical: z.boolean(),
      salaries: z.array(z.object({ qualification: z.string(), amount: z.number() })),
      occupations: z.array(z.object({ code: z.string(), title: z.string(), titleEn: z.string().nullable(), tvet: z.boolean() })),
    }),
  ),
});
export type CareersAnswer = z.infer<typeof CareersAnswer>;

/** Careers for a NEC field of study, from MASCO 2020 (KESUMA's eMASCO); reference data, so cached for hours. */
export async function getCareers(necCode: string) {
  'use cache';
  cacheLife('hours');
  cacheTag('catalogue-reference');
  return get(`/careers?nec=${encodeURIComponent(necCode)}`, CareersAnswer);
}

const Translation = z.object({ source: z.string(), sourceLanguage: z.enum(['ms', 'en']), translated: z.string() });

/** The other-language wording of official programme names and requirement sentences (glossary, local model or an admin). */
async function getTranslations() {
  'use cache';
  cacheLife('minutes');
  cacheTag('catalogue-translations');
  return get('/translations', z.array(Translation));
}

/**
 * Turns official text into the reader's language: BM text into English, and English text into BM. Text with no
 * translation stays as the source wrote it, and so does everything when the translations cannot be read: a page never
 * fails over its wording.
 */
export async function getTranslator(locale: Locale): Promise<(text: string) => string> {
  const other = new Map((await getTranslations().catch(() => [])).filter((t) => t.sourceLanguage !== locale).map((t) => [t.source, t.translated]));
  return (text) => other.get(text) ?? text;
}

/** Names come in the reader's language when one is given; without it, as the official source writes them. */
export async function searchProgrammes(filters: ProgrammeFilters, pageSize = 12, locale: Locale = 'ms') {
  const query = filtersToQuery(filters);
  const [page, tr] = await Promise.all([fetchProgrammes(query, pageSize), getTranslator(locale)]);
  return { ...page, items: page.items.map((p) => ({ ...p, name: tr(p.name) })) };
}

function fetchProgrammes(query: string, pageSize: number) {
  return get(`/programmes?pageSize=${pageSize}${query ? `&${query}` : ''}`, z.object({ items: z.array(ProgramSummary), total: z.number(), page: z.number(), pageSize: z.number() }));
}

/** One programme with its approved details (code, faculty, campuses, careers, fees…), as students may see it. */
export async function getProgramme(id: string, locale: Locale = 'ms') {
  const [programme, tr] = await Promise.all([get(`/programmes/${encodeURIComponent(id)}`, ProgramDetail), getTranslator(locale)]);
  return { ...programme, name: tr(programme.name) };
}

export async function getPublishedRequirements(programIds: string[]) {
  if (programIds.length === 0) return [];
  return get(`/requirements/published?programIds=${programIds.join(',')}`, z.array(PublishedRequirement));
}

const Bilingual = z.object({ ms: z.string(), en: z.string() });
const ActivitySummary = z.object({
  id: z.uuid(),
  fieldId: z.uuid(),
  title: z.string(),
  titleEn: z.string().nullable(),
  type: z.string(),
  summary: z.string().nullable(),
  summaryEn: z.string().nullable(),
  minutes: z.number().nullable(),
  fieldName: z.string(),
  fieldNameEn: z.string().nullable(),
});
export type ActivitySummary = z.infer<typeof ActivitySummary>;
const ActivityDetail = ActivitySummary.extend({
  content: z.object({
    intro: Bilingual,
    steps: z.array(z.object({ prompt: Bilingual, options: z.array(Bilingual).min(2), answer: z.number().int().min(0), explain: Bilingual })),
    outro: Bilingual,
  }),
});
export type ActivityDetail = z.infer<typeof ActivityDetail>;

/** Exploration activities that have content (public). */
export const listActivities = () => get('/activities', z.array(ActivitySummary));
/** One activity with its steps; NotFoundError when it does not exist or has no content. */
export const getActivity = (id: string) => get(`/activities/${id}`, ActivityDetail);
