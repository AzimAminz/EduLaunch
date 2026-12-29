import { format, type Dictionary } from '../i18n/locale';

/** The sentences a rule is told with: the eligibility check's short ones, or the recommendation cards' fuller ones. */
type Texts = Pick<Dictionary['eligibility'], 'grade' | 'gradeMissing' | 'masteryUnknown' | 'credits' | 'cgpa' | 'cgpaMissing' | 'muet' | 'muetMissing' | 'fromList' | 'otherSubject' | 'field'>;

export interface CheckedRule {
  type: 'min_grade' | 'key_subject' | 'min_credits' | 'min_cgpa' | 'min_muet' | 'subjects_from_list' | 'related_field';
  subjectId: string | null;
  required: string | number | null;
  actual: string | number | null;
  passed: boolean;
  minGrade?: string | null;
  subjectIds?: string[];
  /** Not decided from the student's results; they confirm it. */
  unknown?: boolean;
}

const number = (value: string | number | null, digits: number) => (typeof value === 'number' ? value.toFixed(digits) : String(value ?? ''));

/** One checked rule as a sentence in the reader's language: "Matematik: perlu B, anda C+". */
export function explainRule(rule: CheckedRule, subjectNames: ReadonlyMap<string, string>, t: Texts): string {
  const missing = rule.actual === null;
  switch (rule.type) {
    case 'min_credits':
      return format(t.credits, { required: rule.required ?? '', actual: rule.actual ?? 0 });
    case 'subjects_from_list': {
      const names = (rule.subjectIds ?? []).map((id) => subjectNames.get(id) ?? t.otherSubject);
      return format(t.fromList, { required: rule.required ?? '', grade: rule.minGrade ?? '', subjects: names.join(', '), actual: rule.actual ?? 0 });
    }
    case 'min_cgpa':
      return format(missing ? t.cgpaMissing : t.cgpa, { required: number(rule.required, 2), actual: number(rule.actual, 2) });
    case 'min_muet':
      return format(missing ? t.muetMissing : t.muet, { required: number(rule.required, 1), actual: number(rule.actual, 1) });
    case 'related_field':
      // Passed or not on the NEC field; otherwise the broad field differs, or it is left for the student to confirm.
      return rule.unknown ? t.field.unknown : missing ? t.field.other : format(rule.passed ? t.field.met : t.field.notMet, { code: rule.actual ?? '' });
    default: {
      const subject = (rule.subjectId && subjectNames.get(rule.subjectId)) || t.otherSubject;
      // A Tahap Penguasaan the student has not entered is theirs to confirm, not a subject they lack.
      return format(rule.unknown ? t.masteryUnknown : missing ? t.gradeMissing : t.grade, { subject, required: rule.required ?? '', actual: rule.actual ?? '' });
    }
  }
}
