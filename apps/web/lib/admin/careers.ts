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
}
export type CareerFilter = 'all' | 'waiting' | 'chosen' | 'nearest';

/** The fields under a filter and a search (field, programme or chosen career), undecided ones first, then by name. */
export function careerView(fields: CareerFieldView[], filter: CareerFilter, query: string): CareerFieldView[] {
  const q = query.trim().toLowerCase();
  const has = (f: CareerFieldView) => f.options.some((o) => o.chosen);
  return fields
    .filter((f) => filter === 'all' || (filter === 'waiting' ? f.waiting : filter === 'chosen' ? has(f) : !f.waiting && !has(f)))
    .filter((f) => !q || [f.name, f.nec, ...f.programmes, ...f.options.filter((o) => o.chosen).map((o) => o.title)].some((x) => x.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.waiting) - Number(a.waiting) || a.name.localeCompare(b.name));
}

/** The weekly search is late: it never ran, or a run was missed (the model or the service was not there). */
export const searchIsLate = (checkedAt: Date | null, now: number) => checkedAt === null || now - checkedAt.getTime() > 8 * 24 * 60 * 60_000;
