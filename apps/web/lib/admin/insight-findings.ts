import type { Insights } from './insights';

type Share = number | null;
/** The row that stands out: the highest share, or null when it is shared, zero or stands for too few students. */
export function leader<T>(rows: readonly T[], value: (row: T) => Share): T | null {
  const [first, second] = rows.toSorted((a, b) => (value(b) ?? 0) - (value(a) ?? 0));
  return first && value(first) && value(first) !== (second === undefined ? null : value(second)) ? first : null;
}

const GAP = 5;
/** The field whose part of the interest is furthest above its part of the programmes, by at least five points. */
export function shortest(fields: Insights['supply']['fields']) {
  const interest = fields.reduce((n, f) => n + (f.interested ?? 0), 0);
  const programmes = fields.reduce((n, f) => n + f.programmes, 0);
  if (!interest || !programmes) return null;
  const gap = (f: (typeof fields)[number]) => ((f.interested ?? 0) / interest - f.programmes / programmes) * 100;
  const top = leader(fields, (f) => Math.max(0, gap(f)));
  return top && gap(top) >= GAP ? top : null;
}
