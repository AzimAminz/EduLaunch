import type { DataGap } from './api';

/**
 * Missing data on published programmes, shown where it is fixed: a count on each institution's card and the list on
 * its summary. Each fixable gap opens the page where it is filled in; average merit is information only.
 */
const INFO: readonly DataGap[] = ['no_merit'];
export const fixable = (gaps: readonly DataGap[]) => gaps.filter((g) => !INFO.includes(g));

/** Programmes with something an admin can fix, by institution. */
export function gapsByInstitution<R extends { institutionId: string | null; gaps: DataGap[] }>(items: R[]): Map<string, R[]> {
  const out = new Map<string, R[]>();
  for (const item of items) {
    if (!item.institutionId || fixable(item.gaps).length === 0) continue;
    out.set(item.institutionId, [...(out.get(item.institutionId) ?? []), item]);
  }
  return out;
}

/** How many programmes have something to fix. */
export const toFixCount = (items: Array<{ gaps: DataGap[] }>) => items.filter((i) => fixable(i.gaps).length > 0).length;

/** Where a gap is filled in: the requirement wizard for a missing requirement, the programme form otherwise. */
export function fixHref(gap: DataGap, programmeId: string, base: string): string | null {
  if (INFO.includes(gap)) return null;
  return gap === 'no_requirement' ? `${base}/program/${programmeId}/tambah-syarat` : `${base}/program/${programmeId}/sunting`;
}
