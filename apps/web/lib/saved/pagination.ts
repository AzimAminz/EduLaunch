export type SavedView = 'grid' | 'list';

export const GRID_PAGE_SIZE = 9;
export const LIST_PAGE_SIZE = 6;

export const pageSizeFor = (view: SavedView): number => (view === 'list' ? LIST_PAGE_SIZE : GRID_PAGE_SIZE);

export const savedViewOf = (raw: string | string[] | undefined): SavedView => (raw === 'list' ? 'list' : 'grid');

/** Maps the current page to the page containing the same first visible item in the target view. */
export function pageForViewSwitch(currentPage: number, from: SavedView, to: SavedView, totalItems: number): number {
  const safePage = Math.max(1, currentPage);
  const firstIndex = (safePage - 1) * pageSizeFor(from);
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSizeFor(to)));
  return Math.min(totalPages, Math.floor(firstIndex / pageSizeFor(to)) + 1);
}

/**
 * Page numbers with ellipsis markers for compact pagination (e.g. 1 … 4 5 6 … 12).
 * Always includes page 1 and the last page, plus neighbours around the active page.
 */
export function pageItems(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>([1, total, current, current - 1, current + 1]);
  if (current <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }
  if (current >= total - 2) {
    pages.add(total - 1);
    pages.add(total - 2);
    pages.add(total - 3);
  }
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: Array<number | 'ellipsis'> = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i]! - sorted[i - 1]! > 1) out.push('ellipsis');
    out.push(sorted[i]!);
  }
  return out;
}

export function savedHref(lang: string, view: SavedView, page: number): string {
  const params = new URLSearchParams();
  if (view === 'list') params.set('view', 'list');
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `/${lang}/simpanan?${query}` : `/${lang}/simpanan`;
}
