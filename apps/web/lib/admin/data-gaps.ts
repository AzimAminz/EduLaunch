import type { DataGap } from './api';

/**
 * The "Data belum lengkap" list: one tab for everything an admin can fix, one per gap, and average merit as
 * information only. Each fixable gap opens the page where it is filled in (edits still go through review).
 */
export const GAP_TABS = { semua: null, 'tiada-nec': 'no_nec', 'nec-umum': 'nec_no_careers', 'tiada-syarat': 'no_requirement', 'tiada-tempoh': 'no_duration', merit: 'no_merit' } as const satisfies Record<string, DataGap | null>;
export type GapTab = keyof typeof GAP_TABS;

export const isGapTab = (value: unknown): value is GapTab => typeof value === 'string' && value in GAP_TABS;

const INFO: readonly DataGap[] = ['no_merit'];
export const fixable = (gaps: readonly DataGap[]) => gaps.filter((g) => !INFO.includes(g));

/** The rows a tab shows: "semua" lists programmes with something to fix; a gap's tab lists programmes with that gap. */
export function rowsFor<R extends { gaps: DataGap[] }>(items: R[], tab: GapTab): R[] {
  const gap = GAP_TABS[tab];
  return gap ? items.filter((i) => i.gaps.includes(gap)) : items.filter((i) => fixable(i.gaps).length > 0);
}

/** Where a gap is filled in: the requirement wizard for a missing requirement, the programme form otherwise. */
export function fixHref(gap: DataGap, programmeId: string, base: string): string | null {
  if (INFO.includes(gap)) return null;
  return gap === 'no_requirement' ? `${base}/program/${programmeId}/tambah-syarat` : `${base}/program/${programmeId}/sunting`;
}
