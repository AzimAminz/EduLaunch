import type { RuleDetail } from '../../eligibility/domain/rules.js';
import type { Eligibility } from '../../eligibility/domain/eligibility-engine.js';
import type { Riasec } from './scoring.js';
import { interestFit, nudgedFit } from './scoring.js';

/** Programmes checked for one student, by how they came out. `generalOnly` is the part of `eligible` checked on Syarat Am alone. */
export interface Tally {
  eligible: number;
  generalOnly: number;
  almost: number;
  notYet: number;
}
export interface FieldOutlook extends Tally {
  fieldId: string;
  /** Interest-test fit with the field, 0–1; null when the test is not done. */
  fit: number | null;
}

/** The requirement is a subject the student did not take, rather than a grade that is too low. */
export const NOT_TAKEN = 'not_taken';

/**
 * Every programme checked for a student, summed up. The list students see keeps the best 30 of each status, so
 * counting from it would understate eligibility; this is taken before the list is cut.
 */
export interface StudentOutlook {
  fields: FieldOutlook[];
  /** By study level (foundation, diploma, degree…): the next steps open to the student. */
  levels: Array<Tally & { studyLevel: string }>;
  /** Programmes the student does not meet the requirements of. */
  missed: number;
  /** What stands in the way: a subject id (its grade is too low), `not_taken`, or a kind of requirement (min_credits, min_cgpa…). */
  blockers: Array<{ key: string; programmes: number }>;
  /** Checked on target grades, not results: nothing here is formal eligibility. */
  isTargetBased: boolean;
}

interface Checked {
  programId: string;
  eligibility: Eligibility;
  details: { studyLevel: string; generalOnly?: boolean; unmet: RuleDetail[][] };
}

/**
 * Why one group of alternatives is not met. A subject is named only when the student took it and fell short; when none
 * of the subjects asked for was taken, that is the reason.
 */
function blockersIn(group: readonly RuleDetail[], isBelow: (subjectId: string, minGrade: string | null) => boolean): string[] {
  const subjects = group.flatMap((r) => (r.subjectIds ? r.subjectIds.filter((id) => isBelow(id, r.minGrade ?? null)) : r.subjectId && r.actual !== null ? [r.subjectId] : []));
  if (subjects.length) return subjects;
  const others = group.filter((r) => !r.subjectId && !r.subjectIds).map((r) => r.type);
  return others.length ? others : [NOT_TAKEN];
}

export function outlookOf(input: {
  checked: readonly Checked[];
  fieldsOf: (programId: string) => readonly string[];
  fields: ReadonlyArray<{ id: string; riasecWeights: Riasec | null }>;
  riasec: Riasec | null;
  nudges: ReadonlyMap<string, number>;
  isTargetBased: boolean;
  /** The student took the subject, with a grade under the minimum. */
  isBelow: (subjectId: string, minGrade: string | null) => boolean;
}): StudentOutlook {
  const empty = (): Tally => ({ eligible: 0, generalOnly: 0, almost: 0, notYet: 0 });
  const add = (t: Tally, c: Checked) => {
    if (c.eligibility === 'eligible') {
      t.eligible += 1;
      if (c.details.generalOnly) t.generalOnly += 1;
    } else if (c.eligibility === 'almost') t.almost += 1;
    else t.notYet += 1;
  };
  const fields = new Map(
    input.fields.map((f) => [f.id, { ...empty(), fieldId: f.id, fit: input.riasec && f.riasecWeights ? nudgedFit(interestFit(input.riasec, f.riasecWeights), input.nudges.get(f.id)) : null }]),
  );
  const levels = new Map<string, Tally & { studyLevel: string }>();
  const blockers = new Map<string, number>();
  let missed = 0;
  for (const c of input.checked) {
    const level = levels.get(c.details.studyLevel) ?? { ...empty(), studyLevel: c.details.studyLevel };
    levels.set(c.details.studyLevel, level);
    add(level, c);
    for (const id of new Set(input.fieldsOf(c.programId))) {
      const field = fields.get(id);
      if (field) add(field, c);
    }
    if (c.eligibility === 'eligible') continue;
    missed += 1;
    for (const key of new Set(c.details.unmet.flatMap((g) => blockersIn(g, input.isBelow)))) blockers.set(key, (blockers.get(key) ?? 0) + 1);
  }
  return {
    fields: [...fields.values()],
    levels: [...levels.values()],
    missed,
    blockers: [...blockers].map(([key, programmes]) => ({ key, programmes })).sort((a, b) => b.programmes - a.programmes || a.key.localeCompare(b.key)),
    isTargetBased: input.isTargetBased,
  };
}
