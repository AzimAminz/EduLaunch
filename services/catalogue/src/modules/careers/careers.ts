/** One occupation row joined with its unit group, as the query returns it. */
export interface OccupationRow {
  code: string;
  title: string;
  titleEn: string | null;
  tvet: boolean;
  unitCode: string;
  unitTitle: string;
  unitTitleEn: string | null;
  critical: boolean;
  salaries: Array<{ qualification: string; amount: number }>;
}

export interface CareerGroup {
  code: string;
  title: string;
  titleEn: string | null;
  critical: boolean;
  salaries: Array<{ qualification: string; amount: number }>;
  occupations: Array<{ code: string; title: string; titleEn: string | null; tvet: boolean }>;
}

export const MAX_GROUPS = 8;
export const MAX_OCCUPATIONS = 6;

/**
 * Occupations grouped by unit group: the groups with most occupations in the field first (the field's main careers),
 * then critical ones, then by code. Capped so a page stays short.
 */
export function groupCareers(rows: OccupationRow[]): CareerGroup[] {
  const groups = new Map<string, CareerGroup>();
  for (const r of rows) {
    const g = groups.get(r.unitCode) ?? { code: r.unitCode, title: r.unitTitle, titleEn: r.unitTitleEn, critical: r.critical, salaries: r.salaries, occupations: [] };
    if (!g.occupations.some((o) => o.code === r.code)) g.occupations.push({ code: r.code, title: r.title, titleEn: r.titleEn, tvet: r.tvet });
    groups.set(r.unitCode, g);
  }
  return [...groups.values()]
    .sort((a, b) => b.occupations.length - a.occupations.length || Number(b.critical) - Number(a.critical) || a.code.localeCompare(b.code))
    .slice(0, MAX_GROUPS)
    .map((g) => ({ ...g, occupations: g.occupations.sort((a, b) => a.code.localeCompare(b.code)).slice(0, MAX_OCCUPATIONS) }));
}
