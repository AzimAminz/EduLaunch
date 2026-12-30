import type { ProgramSummary, PublishedRequirement, StudentSnapshot } from '@edulaunch/contracts';
import { EligibilityEngine, type EligibilityResult, type GroupResult } from '../../eligibility/domain/eligibility-engine.js';
import type { RuleContext } from '../../eligibility/domain/rules.js';

/** How the student's results compare with a set of programmes: how many they can enter, and the one they come closest to. */
export interface Reach {
  total: number;
  eligible: number;
  almost: number;
  /** The conditions of the closest programme, met and not. */
  closest: GroupResult[];
}

const RANK = { eligible: 0, almost: 1, not_yet: 2 } as const;
const FAR = 20;

/**
 * The eligibility engine with a memory: many programmes publish the same conditions, so each distinct set is checked
 * once per student. It only counts what the engine decides; it has no rules of its own.
 */
export class Checker {
  private readonly engine = new EligibilityEngine();
  private readonly memory = new Map<string, EligibilityResult>();

  constructor(readonly ctx: RuleContext) {}

  with(snapshot: StudentSnapshot): Checker {
    return new Checker({ ...this.ctx, snapshot });
  }

  check(requirement: PublishedRequirement): EligibilityResult {
    const id = signature(requirement);
    let result = this.memory.get(id);
    if (!result) this.memory.set(id, (result = this.engine.check(requirement, this.ctx)));
    return result;
  }

  /** The best result over a programme's candidate categories; null when it publishes nothing to check. */
  best(requirements: PublishedRequirement[]): EligibilityResult | null {
    let best: EligibilityResult | null = null;
    for (const r of requirements) {
      const result = this.check(r);
      if (!best || RANK[result.status] < RANK[best.status] || (result.status === best.status && distance(result) < distance(best))) best = result;
    }
    return best;
  }

  reach(programmes: ProgramSummary[], requirementsOf: (programme: ProgramSummary) => PublishedRequirement[]): Reach {
    const reach: Reach = { total: 0, eligible: 0, almost: 0, closest: [] };
    let closest: EligibilityResult | null = null;
    for (const p of programmes) {
      const result = this.best(requirementsOf(p));
      if (!result) continue;
      reach.total++;
      if (result.status !== 'not_yet') reach[result.status]++;
      if (!closest || RANK[result.status] < RANK[closest.status] || (result.status === closest.status && distance(result) < distance(closest))) closest = result;
    }
    return { ...reach, closest: closest?.groups ?? [] };
  }
}

/** How far a result is from eligible; a subject not taken counts as far. */
export const distance = (result: EligibilityResult): number => result.gaps.reduce((sum, g) => sum + Math.min(g, FAR), 0);

const signatures = new WeakMap<PublishedRequirement, string>();
export function signature(r: PublishedRequirement): string {
  let id = signatures.get(r);
  if (!id) signatures.set(r, (id = r.rules.map((x) => [x.orGroup, x.conditionType, x.subjectId, x.minGrade, x.minValue, x.minCount, x.section, x.subjectIds.join('+'), x.necCodes.join('+'), x.conditionType === 'declaration' ? x.officialText : ''].join(':')).join('|')));
  return id;
}
