import { GradeScales, type PublishedRequirement, type StudentSnapshot } from '@edulaunch/contracts';
import { RuleFactory, isChecked, type EligibilityRule, type RuleContext, type RuleDetail, type RuleOutcome } from './rules.js';

export type Eligibility = 'eligible' | 'almost' | 'not_yet';

/** One requirement group: passes when any of its rules (alternatives) passes. */
export interface GroupResult {
  passed: boolean;
  rules: RuleDetail[];
}

export interface EligibilityResult {
  status: Eligibility;
  passedReasons: string[];
  missing: string[];
  /** How far each failed group is from passing (grade steps, credits, tenths of CGPA/MUET; Infinity when not entered). */
  gaps: number[];
  groups: GroupResult[];
  /** Conditions the student confirms or the university checks (interview, citizenship, health), as written. */
  toConfirm: string[];
}

/** Rules in one group are alternatives: the group passes if any rule passes. */
class RuleGroup {
  constructor(
    private readonly rules: EligibilityRule[],
    private readonly texts: Array<string | null>,
  ) {}

  evaluate(ctx: RuleContext): RuleOutcome & { details: RuleDetail[]; toConfirm: string[] } {
    const outcomes = this.rules.map((r) => r.evaluate(ctx));
    // A subject the student does not take (Asas Sains Komputer beside Reka Bentuk dan Teknologi) does not hold up a
    // group in which the subject they do take falls short.
    const decided = outcomes.some((o) => !o.passed && !o.unknown && o.detail.actual !== null);
    const details = outcomes.map((o) => (o.absent && decided ? { ...o.detail, unknown: false } : o.detail));
    const pass = outcomes.find((o) => o.passed);
    if (pass) return { ...pass, details, toConfirm: [] };
    // Nothing passed, but a line could not be decided: the group is left to the student to confirm, not failed.
    const open = (o: RuleOutcome) => o.unknown && !(o.absent && decided);
    const unsure = outcomes.flatMap((o, i) => (open(o) ? [this.texts[i] ?? o.reason] : []));
    if (unsure.length) return { ...outcomes.find(open)!, details, toConfirm: unsure };
    const closest = outcomes.reduce((a, b) => (b.gap < a.gap ? b : a));
    const reason = outcomes.length > 1 ? `One of: ${outcomes.map((o) => o.reason).join(' / ')}` : closest.reason;
    return { passed: false, gap: closest.gap, reason, detail: closest.detail, details, toConfirm: [] };
  }
}

/**
 * Checks a student against a programme's published requirement.
 * "Almost" = exactly one group fails and it is at most `almostGap` away (one grade step by default), or one grade
 * raised by one step meets every failed group (Bahasa Melayu D to C can meet both "C in Bahasa Melayu" and "two
 * credits").
 */
export class EligibilityEngine {
  constructor(private readonly almostGap = 1) {}

  check(requirement: PublishedRequirement, ctx: RuleContext): EligibilityResult {
    const result = this.evaluate(requirement, ctx);
    if (result.status === 'not_yet' && this.almostGap >= 1 && oneStepRaises(ctx.snapshot).some((snapshot) => this.evaluate(requirement, { ...ctx, snapshot }).status === 'eligible')) {
      return { ...result, status: 'almost' };
    }
    return result;
  }

  private evaluate(requirement: PublishedRequirement, ctx: RuleContext): EligibilityResult {
    const groups = new Map<number, { rules: EligibilityRule[]; texts: Array<string | null> }>();
    const toConfirm: string[] = [];
    for (const dto of requirement.rules) {
      if (dto.conditionType === 'declaration') {
        if (dto.officialText) toConfirm.push(dto.officialText);
        continue;
      }
      if (!isChecked(dto.conditionType)) continue; // notes are context for people, not conditions
      const group = groups.get(dto.orGroup) ?? { rules: [], texts: [] };
      group.rules.push(RuleFactory.create(dto));
      group.texts.push(dto.officialText);
      groups.set(dto.orGroup, group);
    }
    // Groups in the order of their number, as the requirement lists them.
    const outcomes = [...groups.entries()].sort(([a], [b]) => a - b).map(([, g]) => new RuleGroup(g.rules, g.texts).evaluate(ctx));
    // A group left to confirm is not failed; its line joins the conditions to confirm.
    for (const o of outcomes) toConfirm.push(...o.toConfirm);
    const failed = outcomes.filter((o) => !o.passed && o.toConfirm.length === 0);

    const status: Eligibility =
      failed.length === 0 ? 'eligible' : failed.length === 1 && failed[0]!.gap <= this.almostGap ? 'almost' : 'not_yet';
    return {
      status,
      passedReasons: outcomes.filter((o) => o.passed).map((o) => o.reason),
      missing: failed.map((o) => o.reason),
      gaps: failed.map((o) => o.gap),
      groups: outcomes.map((o) => ({ passed: o.passed, rules: o.details })),
      toConfirm,
    };
  }
}

/** The student's results with one grade raised by one step, for each grade that can be raised. */
function oneStepRaises(snapshot: StudentSnapshot): StudentSnapshot[] {
  return snapshot.grades.flatMap((g, i) => {
    const scale = GradeScales[g.scale ?? snapshot.gradeScale] as readonly string[];
    const rank = scale.indexOf(g.grade.toUpperCase());
    if (rank <= 0) return [];
    const grades = snapshot.grades.slice();
    grades[i] = { ...g, grade: scale[rank - 1]! };
    return [{ ...snapshot, grades }];
  });
}
