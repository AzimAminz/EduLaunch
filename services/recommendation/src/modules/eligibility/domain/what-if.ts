import { GradeScales, type PublishedRequirement, type StudentSnapshot } from '@edulaunch/contracts';
import { EligibilityEngine } from './eligibility-engine.js';
import type { RuleContext } from './rules.js';

/** One grade to reach: the subject, the grade the student has, and the grade that gets them in. */
export interface GradeChange {
  subjectId: string;
  from: string;
  to: string;
}

/** The snapshot with some grades replaced (for "what if I get B in Mathematics?"); only subjects the student has. */
export function withGrades(snapshot: StudentSnapshot, overrides: Array<{ subjectId: string; grade: string }>): StudentSnapshot {
  const next = new Map(overrides.map((o) => [o.subjectId, o.grade.trim().toUpperCase()]));
  return { ...snapshot, grades: snapshot.grades.map((g) => (next.has(g.subjectId) ? { ...g, grade: next.get(g.subjectId)! } : g)) };
}

/** A line nothing can be compared with (a subject not taken) counts as far, so it is never "fixed" by a raise. */
const FAR = 20;
const MAX_ROUNDS = 8;

/** How far from eligible: the failed groups, each by how many grade steps (or credits) it is short. */
function shortfall(engine: EligibilityEngine, req: PublishedRequirement, ctx: RuleContext): { eligible: boolean; score: number } {
  const result = engine.check(req, ctx);
  if (result.status === 'eligible') return { eligible: true, score: 0 };
  return { eligible: false, score: result.gaps.reduce((sum, g) => sum + Math.min(g, FAR), 0) };
}

/**
 * The fewest grade steps that make the student eligible, worked out by trying raises and checking each with the
 * engine (so a suggestion is never a guess): each round takes the raise that closes most of the gap per grade step.
 * Null when the student is eligible already, or when raising grades they have cannot get them in.
 */
export function suggestImprovements(requirements: PublishedRequirement[], snapshot: StudentSnapshot, ctx: RuleContext, engine = new EligibilityEngine()): GradeChange[] | null {
  let best: { changes: GradeChange[]; steps: number } | null = null;
  for (const req of requirements) {
    if (engine.check(req, ctx).status === 'eligible') return null;
    let current = snapshot;
    let state = shortfall(engine, req, { ...ctx, snapshot: current });
    for (let round = 0; round < MAX_ROUNDS && !state.eligible; round++) {
      let pick: { snapshot: StudentSnapshot; state: typeof state; value: number; cost: number } | null = null;
      for (const g of current.grades) {
        const scale = GradeScales[g.scale ?? current.gradeScale] as readonly string[];
        const rank = scale.indexOf(g.grade);
        for (let to = rank - 1; to >= 0; to--) {
          const trial = withGrades(current, [{ subjectId: g.subjectId, grade: scale[to]! }]);
          const next = shortfall(engine, req, { ...ctx, snapshot: trial });
          if (state.score - next.score <= 0) continue;
          const value = (state.score - next.score) / (rank - to);
          if (!pick || value > pick.value || (value === pick.value && rank - to < pick.cost)) pick = { snapshot: trial, state: next, value, cost: rank - to };
        }
      }
      if (!pick) break;
      current = pick.snapshot;
      state = pick.state;
    }
    if (!state.eligible) continue;
    const changes = snapshot.grades.flatMap((g) => {
      const to = current.grades.find((c) => c.subjectId === g.subjectId)!.grade;
      return to === g.grade ? [] : [{ subjectId: g.subjectId, from: g.grade, to }];
    });
    const steps = changes.reduce((sum, c) => {
      const scale = GradeScales[snapshot.grades.find((g) => g.subjectId === c.subjectId)!.scale ?? snapshot.gradeScale] as readonly string[];
      return sum + scale.indexOf(c.from) - scale.indexOf(c.to);
    }, 0);
    if (!best || steps < best.steps) best = { changes, steps };
  }
  return best?.changes ?? null;
}
