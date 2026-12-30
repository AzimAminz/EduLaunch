import type { ProgramSummary } from '@edulaunch/contracts';
import { STREAMS, type CatalogueIndex, type FieldProgrammes } from './catalogue-index.js';
import { shortName, words } from './names.js';
import { ENTRY_ROUTE, type Qualification } from './progression.js';

/** What the student chose before: a programme, a course or a stream ("stpm_science"), by name; null when not sure. */
export interface Before {
  qualification: Qualification;
  name: string | null;
}

export interface NextProgrammes {
  /** The closest to what was chosen before, best first; empty when nothing stands out (after a general foundation). */
  close: string[];
  /** Published for other applicants only: no conditions for the student's kind of qualification or stream. */
  refused: string[];
}

const CLOSE_SHOWN = 5;
/** Below this a programme shares too little with the one before to be called close. */
const CLOSE_LEAST = 0.4;
/** And it must come near the best one. */
const CLOSE_OF_BEST = 0.65;
/** The field's names at a level, each with the programmes it stands for (none for a skills course). */
export function namesAt(index: CatalogueIndex, field: FieldProgrammes, to: Qualification): Map<string, ProgramSummary[]> {
  const out = new Map<string, ProgramSummary[]>();
  if (to === 'skm' || to === 'dkm') {
    for (const c of field.skills) if (to === 'dkm' ? c.level === 4 : c.level < 4) out.set(c.name, []);
    return out;
  }
  const lists: Partial<Record<Qualification, ProgramSummary[]>> = { foundation: field.foundations, certificate: field.certificates, diploma: field.diplomas, degree: field.degrees, vocational_college: field.colleges, svm: field.colleges, dvm: field.colleges };
  for (const p of lists[to] ?? []) out.set(shortName(p), [...(out.get(shortName(p)) ?? []), p]);
  return out;
}

/**
 * What follows on from the student's earlier choice. Who a degree takes is read from its published conditions. Which
 * diploma it wants is not published, so closeness only orders the list: shared words (a rare one says more than
 * "teknologi"), the same NEC field, and the meaning of the names when the text model runs.
 */
export function nextProgrammes(index: CatalogueIndex, field: FieldProgrammes, before: Before, to: Qualification, meaning: ReadonlyMap<string, number>): NextProgrammes {
  const names = namesAt(index, field, to);
  const route = ENTRY_ROUTE[before.qualification];
  const category = Object.keys(STREAMS).find((c) => STREAMS[c] === before.name);
  const takes = (p: ProgramSummary) => index.requirements(p.id).some((r) => r.entryRoute === route && (!category || r.sourceCategory?.split(':')[1] === category));
  const taken = new Set([...names].filter(([, list]) => list.some(takes)).map(([name]) => name));
  // Where nothing is published for this kind of applicant, nobody can be said to be refused.
  const refused = taken.size ? [...names.keys()].filter((n) => !taken.has(n)) : [];
  if (!before.name || category) return { close: [], refused };

  const open = [...names].filter(([n]) => !taken.size || taken.has(n));
  const own = [...namesAt(index, field, before.qualification)].find(([n]) => n === before.name)?.[1] ?? [];
  const nec = new Set(own.flatMap((p) => p.necCode ?? []));
  const rarity = (w: string) => Math.log(1 + open.length / (1 + open.filter(([n]) => words(n).includes(w)).length));
  const asked = words(before.name).map((w) => [w, rarity(w)] as const);
  const total = asked.reduce((sum, [, r]) => sum + r, 0);
  const scored = open.map(([name, list]) => {
    const has = new Set(words(name));
    const shared = total ? asked.reduce((sum, [w, r]) => sum + (has.has(w) ? r : 0), 0) / total : 0;
    const same = list.some((p) => p.necCode && nec.has(p.necCode)) ? 1 : 0;
    // Of two that share as much, the one that adds less of its own is closer.
    const extra = has.size ? [...has].filter((w) => asked.some(([a]) => a === w)).length / has.size : 0;
    return { name, score: 0.45 * shared + 0.1 * extra + 0.15 * same + 0.3 * (total ? (meaning.get(name) ?? shared) : 0) };
  });
  const best = Math.max(0, ...scored.map((s) => s.score));
  const close = scored.filter((s) => s.score >= CLOSE_LEAST && s.score >= best * CLOSE_OF_BEST).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return { close: close.slice(0, CLOSE_SHOWN).map((x) => x.name), refused };
}
