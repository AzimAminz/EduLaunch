import { masteryLevelOf, necMatches, type RequirementRuleDto, type StudentSnapshot } from '@edulaunch/contracts';
import { Grade } from './grade.js';

/** Declarations (the student or the university confirms) and notes are read, not checked against results. */
export type CheckedRuleType = Exclude<RequirementRuleDto['conditionType'], 'declaration' | 'note'>;
export const isChecked = (type: RequirementRuleDto['conditionType']): type is CheckedRuleType => type !== 'declaration' && type !== 'note';

export interface RuleContext {
  snapshot: StudentSnapshot;
  subjectNames: ReadonlyMap<string, string>;
  /** NEC field (4 digits) -> the broad catalogue field it belongs to; for related_field lines. */
  necField?: ReadonlyMap<string, string | null>;
}

/**
 * What was checked, as data, so the web app can explain it in the reader's language
 * ("Mathematics: B needed, you have C+"). `actual` is null when the student has not entered it.
 */
export interface RuleDetail {
  type: RequirementRuleDto['conditionType'];
  subjectId: string | null;
  required: string | number | null;
  actual: string | number | null;
  passed: boolean;
  /** subjects_from_list: the grade each listed subject must reach, and the subjects to choose from. */
  minGrade?: string | null;
  subjectIds?: string[];
  /** related_field: the NEC fields accepted. */
  necCodes?: string[];
  /** The line could not be decided from what the student entered; they confirm it themselves. */
  unknown?: boolean;
}

export interface RuleOutcome {
  passed: boolean;
  /** Undecided only because the subject is not in the student's results; a line of the same group that failed decides. */
  absent?: boolean;
  /** Not decided (not failed): the student confirms it. A group with such a line and no pass is listed to confirm. */
  unknown?: boolean;
  /** Distance to passing, in grade steps (or tenths for CGPA/MUET). Infinity when nothing to compare. */
  gap: number;
  /** Plain-language reason (English), kept for the recommendation list until it moves to `detail`. */
  reason: string;
  detail: RuleDetail;
}

/** Template method: every rule answers the same question in its own way. */
export abstract class EligibilityRule {
  constructor(protected readonly dto: RequirementRuleDto) {}

  abstract evaluate(ctx: RuleContext): RuleOutcome;

  protected subjectName(ctx: RuleContext): string {
    return (this.dto.subjectId && ctx.subjectNames.get(this.dto.subjectId)) ?? 'the subject';
  }

  protected detail(required: string | number | null, actual: string | number | null, passed: boolean): RuleDetail {
    return { type: this.dto.conditionType, subjectId: this.dto.subjectId, required, actual, passed };
  }
}

export class MinGradeRule extends EligibilityRule {
  evaluate(ctx: RuleContext): RuleOutcome {
    const name = this.subjectName(ctx);
    const taken = ctx.snapshot.grades.find((g) => g.subjectId === this.dto.subjectId);
    const level = masteryLevelOf(this.dto.minGrade);
    if (level !== null) return this.mastery(name, level, taken);
    // Not taken: nothing to compare, and the student's main scale may not have the minimum (B- is an STPM grade, not SPM).
    if (!taken) {
      const letter = this.dto.minGrade!;
      return { passed: false, gap: Infinity, reason: `${name} ${letter} needed — not taken`, detail: this.detail(letter, null, false) };
    }
    // A subject belongs to one exam, so its grade and the minimum use that exam's scale (SPM, STPM…).
    const scale = taken.scale ?? ctx.snapshot.gradeScale;
    const minimum = Grade.of(scale, this.dto.minGrade!);
    const grade = Grade.of(scale, taken.grade);
    return grade.meets(minimum)
      ? { passed: true, gap: 0, reason: `${name} ${grade.letter} — minimum ${minimum.letter}`, detail: this.detail(minimum.letter, grade.letter, true) }
      : { passed: false, gap: grade.stepsShortOf(minimum), reason: `${name} needs ${minimum.letter} (you have ${grade.letter})`, detail: this.detail(minimum.letter, grade.letter, false) };
  }

  /**
   * A Tahap Penguasaan (PBD) asked of a Form 1–3 subject, compared with the TP the student entered. Never worked out
   * from the exam grade: without a TP the line is left for the student to confirm.
   */
  private mastery(name: string, needed: number, taken: StudentSnapshot['grades'][number] | undefined): RuleOutcome {
    const required = `TP${needed}`;
    const actual = taken?.masteryLevel ?? null;
    if (actual === null) return { passed: false, unknown: true, absent: !taken, gap: Infinity, reason: `${name} ${required} to confirm`, detail: { ...this.detail(required, null, false), unknown: true } };
    return actual >= needed
      ? { passed: true, gap: 0, reason: `${name} TP${actual} — minimum ${required}`, detail: this.detail(required, `TP${actual}`, true) }
      : { passed: false, gap: needed - actual, reason: `${name} needs ${required} (you have TP${actual})`, detail: this.detail(required, `TP${actual}`, false) };
  }
}

/**
 * Which exams a credits line counts, from the level it is written for: an STPM or Matrikulasi / Asasi section
 * ("Gred B- dalam mana-mana DUA (2) mata pelajaran pada peringkat Matrikulasi / Asasi") counts those grades; with no
 * level, the main grades (SPM, or school grades before SPM).
 */
function creditScales(section: string | null, main: string): readonly string[] {
  if (section && /\bSTPM\b/i.test(section)) return ['stpm'];
  if (section && /MATRIK|ASASI/i.test(section)) return ['matriculation', 'foundation'];
  return [main];
}

/** For example "credit (C) in at least 5 subjects", or "B- in any two subjects at matriculation". */
export class MinCreditsRule extends EligibilityRule {
  evaluate(ctx: RuleContext): RuleOutcome {
    const needed = this.dto.minValue ?? 0;
    const main = ctx.snapshot.gradeScale;
    const scales = creditScales(this.dto.section ?? null, main);
    const letter = this.dto.minGrade ?? 'C';
    const count = ctx.snapshot.grades.filter((g) => {
      const scale = g.scale ?? main;
      if (!scales.includes(scale)) return false;
      try {
        return Grade.of(scale, g.grade).meets(Grade.of(scale, letter));
      } catch {
        return false; // the minimum is not a grade on this scale
      }
    }).length;
    return count >= needed
      ? { passed: true, gap: 0, reason: `${count} credits — minimum ${needed}`, detail: this.detail(needed, count, true) }
      : { passed: false, gap: needed - count, reason: `Needs ${needed} credits (you have ${count})`, detail: this.detail(needed, count, false) };
  }
}

abstract class MinNumberRule extends EligibilityRule {
  protected abstract label: string;
  protected abstract value(s: StudentSnapshot): number | null;

  evaluate(ctx: RuleContext): RuleOutcome {
    const needed = this.dto.minValue ?? 0;
    const actual = this.value(ctx.snapshot);
    if (actual === null) return { passed: false, gap: Infinity, reason: `${this.label} ${needed} needed — not entered`, detail: this.detail(needed, null, false) };
    return actual >= needed
      ? { passed: true, gap: 0, reason: `${this.label} ${actual} — minimum ${needed}`, detail: this.detail(needed, actual, true) }
      : { passed: false, gap: Math.round((needed - actual) * 10), reason: `${this.label} needs ${needed} (you have ${actual})`, detail: this.detail(needed, actual, false) };
  }
}

export class MinCgpaRule extends MinNumberRule {
  protected label = 'CGPA';
  protected value(s: StudentSnapshot) {
    return s.cgpa;
  }
}

export class MinMuetRule extends MinNumberRule {
  protected label = 'MUET band';
  protected value(s: StudentSnapshot) {
    return s.muetBand;
  }
}

/** For example "Gred C dalam TIGA (3) mata pelajaran: Physics, Chemistry, Biology, Mathematics". */
export class SubjectsFromListRule extends EligibilityRule {
  evaluate(ctx: RuleContext): RuleOutcome {
    const needed = this.dto.minCount ?? 1;
    const listed = new Set(this.dto.subjectIds);
    const level = masteryLevelOf(this.dto.minGrade);
    const count = ctx.snapshot.grades.filter((g) => {
      if (!listed.has(g.subjectId)) return false;
      if (level !== null) return (g.masteryLevel ?? 0) >= level;
      // Each subject keeps its own exam's scale (SPM, STPM…).
      const scale = g.scale ?? ctx.snapshot.gradeScale;
      return Grade.of(scale, g.grade).meets(Grade.of(scale, this.dto.minGrade ?? 'C'));
    }).length;
    const detail = { ...this.detail(needed, count, count >= needed), minGrade: this.dto.minGrade, subjectIds: [...this.dto.subjectIds] };
    // Listed subjects whose TP the student has not entered could still make up the number: theirs to confirm.
    const unsure = level === null ? 0 : ctx.snapshot.grades.filter((g) => listed.has(g.subjectId) && (g.masteryLevel ?? null) === null).length;
    if (count < needed && count + unsure >= needed) return { passed: false, unknown: true, gap: Infinity, reason: `${this.dto.minGrade} in ${needed} of the listed subjects to confirm`, detail: { ...detail, unknown: true } };
    return count >= needed
      ? { passed: true, gap: 0, reason: `${count} of the listed subjects at ${this.dto.minGrade} — minimum ${needed}`, detail }
      : { passed: false, gap: needed - count, reason: `Needs ${this.dto.minGrade} in ${needed} of the listed subjects (you have ${count})`, detail };
  }
}

/**
 * "Diploma dalam bidang berkaitan": the diploma or certificate the student holds must be in one of the listed NEC
 * fields. Decided on the NEC field when the student chose one; when only the broad field is known, a matching broad
 * field leaves it for the student to confirm (a near field may or may not count) and a different one does not pass;
 * a field the student typed (not in the catalogue) is left to confirm.
 */
export class RelatedFieldRule extends EligibilityRule {
  evaluate(ctx: RuleContext): RuleOutcome {
    const listed = this.dto.necCodes ?? [];
    const prior = ctx.snapshot.priorStudy ?? null;
    const base = { ...this.detail(listed.join(', '), null, false), necCodes: [...listed] };
    if (prior?.necCode) {
      const passed = necMatches(listed, prior.necCode);
      const detail = { ...base, actual: prior.necCode, passed };
      return passed
        ? { passed, gap: 0, reason: `Earlier study in NEC field ${prior.necCode} — accepted`, detail }
        : { passed, gap: Infinity, reason: `Needs earlier study in NEC field ${listed.join(', ')} (yours is ${prior.necCode})`, detail };
    }
    if (prior?.fieldId) {
      const broad = new Set(listed.map((code) => ctx.necField?.get(code)).filter((f): f is string => !!f));
      if (!broad.has(prior.fieldId)) {
        return { passed: false, gap: Infinity, reason: `Needs earlier study in NEC field ${listed.join(', ')}`, detail: base };
      }
    }
    return { passed: false, unknown: true, gap: Infinity, reason: 'Earlier field of study to confirm', detail: { ...base, unknown: true } };
  }
}

/** Factory: maps the stored rule type to its class (open for new rule types). */
export class RuleFactory {
  private static readonly registry: Record<CheckedRuleType, new (dto: RequirementRuleDto) => EligibilityRule> = {
    min_grade: MinGradeRule,
    key_subject: MinGradeRule,
    min_credits: MinCreditsRule,
    min_cgpa: MinCgpaRule,
    min_muet: MinMuetRule,
    subjects_from_list: SubjectsFromListRule,
    related_field: RelatedFieldRule,
  };

  static create(dto: RequirementRuleDto): EligibilityRule {
    if (!isChecked(dto.conditionType)) throw new Error(`${dto.conditionType} lines are not checked`);
    return new RuleFactory.registry[dto.conditionType](dto);
  }
}
