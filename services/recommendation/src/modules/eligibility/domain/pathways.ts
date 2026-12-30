import { routesFor, type ProgramSummary, type PublishedRequirement, type StudentSnapshot, type StudyLevel } from '@edulaunch/contracts';
import { EligibilityEngine, type Eligibility } from './eligibility-engine.js';
import { bestOf, isGeneralOnly, requirementsFor } from './entry-route.js';
import type { RuleContext } from './rules.js';

/**
 * Other ways into a programme the student cannot enter yet, worked out from the catalogue rather than written by hand:
 * - steps: the programme also takes students through another route (a diploma, matriculation or foundation, STPM);
 *   the programmes of that route, in a related field, that the student can enter now (or almost);
 * - similar: programmes at the same level in a related field that the student can enter now (or almost).
 * Only programmes with a published requirement are offered, checked like any other: nothing is guessed.
 */
export interface PathwayOption {
  programId: string;
  name: string;
  institutionId: string | null;
  studyLevel: StudyLevel;
  necCode: string | null;
  status: Extract<Eligibility, 'eligible' | 'almost'>;
  sameInstitution: boolean;
  /** Checked on Syarat Am only (see isGeneralOnly). */
  generalOnly: boolean;
}

export interface PathwayStep {
  /** The route the target programme takes (diploma, matrikulasi, stpm…). */
  route: string;
  /** Programmes of that route the student can enter; empty for a step outside the catalogue (STPM at school). */
  options: PathwayOption[];
}

export interface Pathways {
  steps: PathwayStep[];
  similar: PathwayOption[];
}

/** Which programmes lead to a route: a diploma for the diploma route, matriculation or foundation for "matrikulasi"… */
const STEP_LEVELS: Partial<Record<string, StudyLevel[]>> = {
  diploma: ['diploma'],
  matrikulasi: ['matriculation', 'foundation'],
  sijil: ['certificate'],
  svm: ['skills'],
  skm: ['skills'],
  dkm: ['skills'],
};
/** Routes reached outside the catalogue: STPM is Form 6 at school. */
const SCHOOL_STEPS = new Set(['stpm']);
/** Students who can still take a step before the target (later students have taken theirs). */
const STEPPING = new Set<StudentSnapshot['educationLevel']>(['form4_5', 'after_spm', 'after_certificate']);
const MAX = 5;

/** How close two programmes' fields are: same NEC field 0, same narrow field 1, same broad field 2, a shared catalogue field 3; null when unrelated. */
export function closeness(a: ProgramSummary, b: ProgramSummary): number | null {
  if (a.necCode && b.necCode) {
    if (a.necCode === b.necCode) return 0;
    if (a.necCode.slice(0, 3) === b.necCode.slice(0, 3)) return 1;
    if (a.necCode.slice(0, 2) === b.necCode.slice(0, 2)) return 2;
  }
  return a.fieldIds.some((f) => b.fieldIds.includes(f)) ? 3 : null;
}

/** The levels of the programmes that could be a step towards the target for this student. */
export function stepLevels(target: ProgramSummary, snapshot: StudentSnapshot): StudyLevel[] {
  if (!STEPPING.has(snapshot.educationLevel)) return [];
  const own = new Set<string>(routesFor(snapshot));
  return target.entryRoutes.filter((r) => !own.has(r)).flatMap((r) => STEP_LEVELS[r] ?? []);
}

export function findPathways(
  input: { target: ProgramSummary; candidates: ProgramSummary[]; requirements: PublishedRequirement[]; snapshot: StudentSnapshot; ctx: RuleContext; targetEligible: boolean },
  engine = new EligibilityEngine(),
): Pathways {
  const { target, snapshot } = input;
  const own = new Set<string>(routesFor(snapshot));

  const option = (p: ProgramSummary): (PathwayOption & { close: number }) | null => {
    const close = closeness(target, p);
    if (close === null || p.id === target.id) return null;
    const best = bestOf(requirementsFor(input.requirements.filter((r) => r.programId === p.id), snapshot), (r) => engine.check(r, input.ctx));
    if (!best || best.result.status === 'not_yet') return null;
    return { programId: p.id, name: p.name, institutionId: p.institutionId, studyLevel: p.studyLevel, necCode: p.necCode, status: best.result.status, sameInstitution: !!target.institutionId && p.institutionId === target.institutionId, generalOnly: isGeneralOnly(best.requirement), close };
  };
  // Can enter first, then the same institution, then the closest field, then by name.
  const rank = (list: Array<PathwayOption & { close: number }>) =>
    list
      .sort((a, b) => (a.status === b.status ? 0 : a.status === 'eligible' ? -1 : 1) || Number(b.sameInstitution) - Number(a.sameInstitution) || a.close - b.close || a.name.localeCompare(b.name))
      .slice(0, MAX)
      .map(({ close: _close, ...rest }) => rest);

  const steps: PathwayStep[] = [];
  if (STEPPING.has(snapshot.educationLevel)) {
    for (const route of target.entryRoutes) {
      if (own.has(route)) continue;
      if (SCHOOL_STEPS.has(route) && snapshot.educationLevel !== 'after_certificate') {
        steps.push({ route, options: [] });
        continue;
      }
      const levels = STEP_LEVELS[route];
      if (!levels) continue;
      const options = rank(input.candidates.filter((p) => levels.includes(p.studyLevel)).flatMap((p) => option(p) ?? []));
      if (options.length) steps.push({ route, options });
    }
  }
  const similar = input.targetEligible ? [] : rank(input.candidates.filter((p) => p.studyLevel === target.studyLevel).flatMap((p) => option(p) ?? []));
  return { steps, similar };
}
