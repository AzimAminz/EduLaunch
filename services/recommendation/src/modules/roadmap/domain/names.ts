import type { ProgramSummary } from '@edulaunch/contracts';

const DEGREE_MARK = / \((?:Kampus|Universiti|MJIIT|Mod|[23]u[12]i)[^)]*\)$|,? \(?(?:dengan )?Kepujian ?\)?$/i;
const INSTITUTION_MARK = / \((?:KPM|UiTM|Kampus [^)]*)\)$| UKM$| \/ .*$/;

/** The name a programme goes by on the roadmap, without the institution or honours: one name for all who teach it. */
export function shortName(p: Pick<ProgramSummary, 'name' | 'studyLevel'>): string {
  if (p.studyLevel !== 'degree') return p.name.replace(INSTITUTION_MARK, '');
  let name = p.name;
  for (let before = ''; before !== name; ) [before, name] = [name, name.replace(DEGREE_MARK, '')];
  return name;
}

/** Words that name the level, or are too general to name a subject: "Sains Komputer" is not close to "Sains Pentadbiran". */
const EMPTY_WORDS = new Set(['sains', 'stem', 'asasipintar', 'asasi', 'sijil', 'diploma', 'ijazah', 'sarjana', 'muda', 'bacelor', 'dan', 'dengan', 'kepujian', 'dalam', 'bagi', 'untuk']);

/** The words of a name that say what it is about. */
export const words = (name: string) => [...new Set(name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !EMPTY_WORDS.has(w)))];
