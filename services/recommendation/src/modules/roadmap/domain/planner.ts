import { GradeScales, type ProgramSummary, type PublishedRequirement, type StudentSnapshot } from '@edulaunch/contracts';
import { suggestImprovements, withGrades } from '../../eligibility/domain/what-if.js';
import type { CatalogueIndex, FieldProgrammes, KeySubject } from './catalogue-index.js';
import { distance, signature, type Checker } from './checker.js';

export type Priority = 'high' | 'medium' | 'low' | 'done';

export interface SubjectTarget {
  subjectId: string;
  /** The grade in the student's results; null when they do not take the subject. */
  current: string | null;
  /** The lowest grade that counts: what the nearest programme needs, or what most of the field asks. */
  required: string;
  /** What to aim for: meets three in four of the field's programmes, but no more than a few steps away. */
  suggested: string;
  /** Grade steps from the current grade to `suggested`; null when the subject is not taken. */
  steps: number | null;
  priority: Priority;
  /** Share of the field's programmes that name this subject (0–1); null for a general condition. */
  share: number | null;
  /** The nearest programme cannot be entered without raising this one. */
  blocks: boolean;
}

export interface NumberTarget {
  kind: 'cgpa' | 'muet';
  current: number | null;
  required: number;
  suggested: number;
}

export interface TargetPlan {
  /**
   * school: Form 1–3, towards SPM subjects. spm: targets still open (Form 4–5). fixed: SPM is over, so this says what
   * holds the student back, not what to raise. degree: results after SPM, towards degree entry.
   */
  mode: 'school' | 'spm' | 'fixed' | 'degree';
  /** What the counts are over: the field's degrees (their SPM conditions), its diplomas, or its degree entry. */
  goal: 'degree' | 'diploma';
  subjects: SubjectTarget[];
  numbers: NumberTarget[];
  /** Programmes whose checked conditions are met now, with every `required` grade, and with every `suggested` one. */
  opens: { total: number; now: number; required: number; suggested: number };
}

/** A target further than this many grade steps is not realistic in one school year: the next stage is suggested instead. */
export const REALISTIC_STEPS = 3;
/** Programmes the grade search is run on: the closest ones, or it would try hundreds of sets of conditions. */
const NEAREST = 6;
const SHOWN_FROM_SHARE = 0.3;
const MAX_SUBJECTS = 7;

const rankOf = (scale: keyof typeof GradeScales, grade: string) => (GradeScales[scale] as readonly string[]).indexOf(grade);

/**
 * Works out grade targets for a field. Every number comes from published conditions, and every "opens N programmes"
 * is the eligibility engine's answer for those grades, so a target is never a guess.
 */
export function planTargets(input: {
  index: CatalogueIndex;
  field: FieldProgrammes;
  checker: Checker;
  mode: TargetPlan['mode'];
  goal: TargetPlan['goal'];
  /** The programmes aimed for, and the conditions of each that the student's results can meet. */
  programmes: ProgramSummary[];
  requirementsOf: (p: ProgramSummary) => PublishedRequirement[];
  /** Subjects worth showing besides those a programme blocks on. */
  keySubjects: KeySubject[];
  numbers: { cgpa: { lowest: number; demanding: number } | null; muet: { lowest: number; demanding: number } | null } | null;
}): TargetPlan {
  const { checker, programmes, requirementsOf } = input;
  const snapshot = checker.ctx.snapshot;
  const taken = new Map(snapshot.grades.map((g) => [g.subjectId, g]));
  const scaleOf = (id: string) => taken.get(id)?.scale ?? snapshot.gradeScale;

  const nearest = nearestGrades(input);
  const targets = new Map<string, SubjectTarget>();
  const add = (subjectId: string, required: string, demanding: string, share: number | null, blocks: boolean) => {
    const scale = scaleOf(subjectId);
    const current = taken.get(subjectId)?.grade ?? null;
    const [min, wish] = [rankOf(scale, required), rankOf(scale, demanding)];
    if (min < 0) return;
    let aim = Math.min(min, wish < 0 ? min : wish);
    const have = current === null ? null : rankOf(scale, current);
    if (have !== null && have > aim) aim = Math.max(aim, have - REALISTIC_STEPS);
    // Never below the minimum just because it is far: then the minimum itself is the target.
    aim = Math.min(aim, min);
    const steps = have === null ? null : Math.max(0, have - aim);
    const priority: Priority = steps === 0 ? 'done' : blocks || have === null || have > min ? 'high' : (share ?? 0) >= 0.5 ? 'medium' : 'low';
    targets.set(subjectId, { subjectId, current, required, suggested: GradeScales[scale][aim]!, steps, priority, share, blocks });
  };

  for (const [subjectId, grade] of nearest) {
    const key = input.keySubjects.find((k) => k.subjectId === subjectId);
    add(subjectId, grade, key?.demanding ?? grade, key?.share ?? null, true);
  }
  for (const k of input.keySubjects) {
    if (targets.has(k.subjectId) || k.share < SHOWN_FROM_SHARE) continue;
    // One of several to choose from matters only when the student takes it.
    if (!k.must && !taken.has(k.subjectId)) continue;
    add(k.subjectId, k.usual, k.demanding, k.share, false);
  }

  const PRIORITY = { high: 0, medium: 1, low: 2, done: 3 };
  const subjects = [...targets.values()]
    .sort((a, b) => Number(b.blocks) - Number(a.blocks) || PRIORITY[a.priority] - PRIORITY[b.priority] || (b.share ?? 0) - (a.share ?? 0) || (b.steps ?? 0) - (a.steps ?? 0))
    .slice(0, MAX_SUBJECTS);

  const numbers: NumberTarget[] = [];
  const wanted = (kind: NumberTarget['kind'], current: number | null, range: { lowest: number; demanding: number } | null) => {
    if (range) numbers.push({ kind, current, required: range.lowest, suggested: Math.max(range.demanding, range.lowest) });
  };
  wanted('cgpa', snapshot.cgpa, input.numbers?.cgpa ?? null);
  wanted('muet', snapshot.muetBand, input.numbers?.muet ?? null);

  const open = (grade: (t: SubjectTarget) => string, value: (n: NumberTarget) => number) => {
    const raised = raise(snapshot, subjects.filter((t) => t.current !== null).map((t) => ({ subjectId: t.subjectId, grade: grade(t) })));
    const next: StudentSnapshot = {
      ...raised,
      cgpa: atLeast(snapshot.cgpa, numbers.find((n) => n.kind === 'cgpa'), value),
      muetBand: atLeast(snapshot.muetBand, numbers.find((n) => n.kind === 'muet'), value),
    };
    return checker.with(next).reach(programmes, requirementsOf).eligible;
  };
  const now = checker.reach(programmes, requirementsOf);
  return {
    mode: input.mode,
    goal: input.goal,
    subjects,
    numbers,
    opens: { total: now.total, now: now.eligible, required: open((t) => t.required, (n) => n.required), suggested: open((t) => t.suggested, (n) => n.suggested) },
  };
}

const atLeast = (current: number | null, target: NumberTarget | undefined, value: (n: NumberTarget) => number) => (target ? Math.max(current ?? 0, value(target)) : current);

/** Grades raised to the targets; one that is better already stays. */
function raise(snapshot: StudentSnapshot, targets: Array<{ subjectId: string; grade: string }>): StudentSnapshot {
  return withGrades(
    snapshot,
    targets.filter((t) => {
      const g = snapshot.grades.find((x) => x.subjectId === t.subjectId)!;
      const scale = g.scale ?? snapshot.gradeScale;
      return rankOf(scale, t.grade) >= 0 && rankOf(scale, t.grade) < rankOf(scale, g.grade);
    }),
  );
}

/** The fewest raises that open one more programme (checked by the engine); empty when none can, or none is needed. */
function nearestGrades({ checker, programmes, requirementsOf }: { checker: Checker; programmes: ProgramSummary[]; requirementsOf: (p: ProgramSummary) => PublishedRequirement[] }): Map<string, string> {
  const open = new Map<string, PublishedRequirement>();
  for (const p of programmes) {
    const own = requirementsOf(p);
    const best = checker.best(own);
    if (!best) continue;
    if (best.status === 'eligible') return new Map(); // a door is open already; what remains widens the choice
    for (const r of own) open.set(signature(r), r);
  }
  const closest = [...open.values()].sort((a, b) => distance(checker.check(a)) - distance(checker.check(b))).slice(0, NEAREST);
  const changes = closest.length ? suggestImprovements(closest, checker.ctx.snapshot, checker.ctx) : null;
  return new Map((changes ?? []).map((c) => [c.subjectId, c.to]));
}
