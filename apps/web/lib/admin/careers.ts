import type { CareerDraftsAnswer } from './api';

type Field = CareerDraftsAnswer['fields'][number];

/** A field with proposals no admin has looked at yet: what the home page counts. Once decided it never comes back. */
export const awaitsChoice = (f: Pick<Field, 'isGap' | 'drafts'>) => f.isGap && f.drafts.length > 0 && f.drafts.every((d) => d.status === 'pending');

export interface CareerFieldView {
  nec: string;
  name: string;
  programmes: string[];
  options: Array<{ code: string; title: string; unit: string; chosen: boolean }>;
  waiting: boolean;
  /** The field group (first three digits) whose general careers students see while none is chosen. */
  group?: { code: string; name: string };
}
export type CareerFilter = 'all' | 'waiting' | 'chosen' | 'nearest';

export const CAREER_SORTS = ['waiting', 'name', 'nameDesc', 'programmes'] as const;
export type CareerSort = (typeof CAREER_SORTS)[number];

const byName = (a: CareerFieldView, b: CareerFieldView) => a.name.localeCompare(b.name);
const ORDER: Record<CareerSort, (a: CareerFieldView, b: CareerFieldView) => number> = {
  waiting: (a, b) => Number(b.waiting) - Number(a.waiting) || byName(a, b),
  name: byName,
  nameDesc: (a, b) => byName(b, a),
  programmes: (a, b) => b.programmes.length - a.programmes.length || byName(a, b),
};

/** The fields under a filter and a search (field, programme or chosen career), in the order asked for. */
export function careerView(fields: CareerFieldView[], filter: CareerFilter, query: string, sort: CareerSort = 'waiting'): CareerFieldView[] {
  const q = query.trim().toLowerCase();
  const has = (f: CareerFieldView) => f.options.some((o) => o.chosen);
  return fields
    .filter((f) => filter === 'all' || (filter === 'waiting' ? f.waiting : filter === 'chosen' ? has(f) : !f.waiting && !has(f)))
    .filter((f) => !q || [f.name, f.nec, ...f.programmes, ...f.options.filter((o) => o.chosen).map((o) => o.title)].some((x) => x.toLowerCase().includes(q)))
    .sort(ORDER[sort]);
}

export interface CareerSuggestion {
  kind: 'field' | 'programme' | 'career';
  text: string;
}

/**
 * What the search can find for the text typed so far: names that start with it first. Nothing typed yet suggests
 * the fields themselves, so the list also shows what can be searched for.
 */
export function careerSuggestions(fields: CareerFieldView[], query: string, limit = 6): CareerSuggestion[] {
  const q = query.trim().toLowerCase();
  const all = new Map<string, CareerSuggestion>();
  const add = (kind: CareerSuggestion['kind'], text: string) => all.set(`${kind}:${text}`, { kind, text });
  for (const f of careerView(fields, 'all', '')) {
    add('field', f.name);
    if (!q) continue;
    for (const p of f.programmes) add('programme', p);
    for (const o of f.options) if (o.chosen) add('career', o.title);
  }
  return [...all.values()]
    .filter((s) => s.text.toLowerCase().includes(q) && s.text.toLowerCase() !== q)
    .sort((a, b) => Number(b.text.toLowerCase().startsWith(q)) - Number(a.text.toLowerCase().startsWith(q)))
    .slice(0, limit);
}

/** The weekly search is late: it never ran, or a run was missed (the model or the service was not there). */
export const searchIsLate = (checkedAt: Date | null, now: number) => checkedAt === null || now - checkedAt.getTime() > 8 * 24 * 60 * 60_000;
