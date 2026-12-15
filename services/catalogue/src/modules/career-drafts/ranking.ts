/** How many occupations are proposed per NEC field. */
export const MAX_DRAFTS_PER_FIELD = 12;

export interface Candidate {
  code: string;
  title: string;
  titleEn: string | null;
}

/** The text that describes an NEC field to the model: its name, its programmes and the careers their official pages list. */
export function fieldQuery(necName: string, programmes: Array<{ name: string; careers: string[] }>): string {
  const names = [...new Set(programmes.map((p) => p.name))].slice(0, 10);
  const careers = [...new Set(programmes.flatMap((p) => p.careers))].slice(0, 20);
  return [necName, ...names, ...careers].join('; ');
}

/** The occupation text the model compares: its Malay and English titles. */
export const candidateText = (c: Candidate) => (c.titleEn ? `${c.title} (${c.titleEn})` : c.title);

/** Highest similarity first, capped; ties keep MASCO code order so drafts are stable between runs. */
export function rank(candidates: Candidate[], scores: number[], max = MAX_DRAFTS_PER_FIELD): Array<Candidate & { score: number }> {
  return candidates
    .map((c, i) => ({ ...c, score: scores[i] ?? 0 }))
    .sort((a, b) => b.score - a.score || a.code.localeCompare(b.code))
    .slice(0, max);
}

/** The search for careers runs by itself this often. */
const WEEK_MS = 7 * 24 * 60 * 60_000;

/** Never run, or last finished a week ago or more. */
export const weeklyDue = (last: Date | null, now: Date) => last === null || now.getTime() - last.getTime() >= WEEK_MS;
