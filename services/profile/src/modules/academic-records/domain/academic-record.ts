import { AggregateRoot, DomainError, createEvent } from '@edulaunch/ddd';
import { Events, MASTERY_MAX, MASTERY_MIN, MAX_SEMESTERS, MatriculationStreams, MuetBands, hasCgpa, hasSemesters, hasProgramme, hasSubjectGrades, isValidGrade, qualificationLevelsFor, requiresSubjects, type RecordQualification, NEC_CODE } from '@edulaunch/contracts';

export type RecordKind = 'actual' | 'target' | 'school';

export interface SubjectGrade {
  subjectId: string;
  grade: string;
  /** Name typed by the student for a subject that is not in the catalogue; null for catalogue subjects. */
  customName: string | null;
  ocrConfidence: number | null;
  /** Form 1–3: the subject's Tahap Penguasaan (PBD, 1 to 6); null when not entered, and for every other result. */
  masteryLevel: number | null;
}

export const MAX_CUSTOM_NAME = 80;

export interface ResultDetails {
  cgpa: number | null;
  muetBand: number | null;
  /** Programme-based qualifications only (diploma, DVM, DKM, certificate, SVM, SKM, foundation). */
  fieldId: string | null;
  /** The field typed by the student when it is not in the catalogue; used instead of `fieldId`. */
  customFieldName?: string | null;
  /** The detailed field of study as a National Education Code (4 digits, e.g. 0613 Computer Science); optional. */
  necCode?: string | null;
  programmeName: string | null;
  /** SKM 1–3, DKM 4 / DLKM 5. */
  qualificationLevel?: number | null;
  /** Matriculation only: its stream (science_1…3, engineering, accounting, professional_accounting). */
  stream?: string | null;
  /** Matriculation and foundation: GPA (PNGS) of each semester in order, null where not entered. */
  semesterGpas?: Array<number | null> | null;
}

interface AcademicRecordProps {
  studentId: string;
  qualification: RecordQualification;
  kind: RecordKind;
  examYear: number | null;
  /** School grades: Form 1–3; SPM targets: Form 4–5; null for every other record (or an old one not told yet). */
  formLevel: number | null;
  cgpa: number | null;
  muetBand: number | null;
  fieldId: string | null;
  customFieldName: string | null;
  necCode: string | null;
  programmeName: string | null;
  qualificationLevel: number | null;
  stream: string | null;
  semesterGpas: Array<number | null> | null;
  subjects: SubjectGrade[];
  status: 'draft' | 'confirmed';
  confirmedAt: Date | null;
}

/**
 * A set of results (actual, target or school grades). Students add or remove subjects
 * because not everyone takes the same ones. Nothing is used for eligibility until confirmed.
 */
export class AcademicRecord extends AggregateRoot<string, AcademicRecordProps> {
  static start(id: string, input: { studentId: string; qualification: RecordQualification; kind: RecordKind; examYear: number | null }): AcademicRecord {
    if ((input.kind === 'school') !== (input.qualification === 'school')) {
      throw new DomainError('invalid_record', 'School grades use the school grade scale, and only school records use it');
    }
    if (input.kind === 'target' && input.qualification !== 'spm') throw new DomainError('invalid_record', 'Only SPM has target grades');
    return new AcademicRecord(id, { ...input, formLevel: null, cgpa: null, muetBand: null, fieldId: null, customFieldName: null, necCode: null, programmeName: null, qualificationLevel: null, stream: null, semesterGpas: null, subjects: [], status: 'draft', confirmedAt: null });
  }

  static restore(id: string, props: AcademicRecordProps): AcademicRecord {
    return new AcademicRecord(id, props);
  }

  get subjects(): readonly SubjectGrade[] {
    return this.props.subjects;
  }

  get isConfirmed(): boolean {
    return this.props.status === 'confirmed';
  }

  setGrade(subjectId: string, grade: string, ocrConfidence: number | null = null): void {
    const normalised = this.validGrade(grade);
    const existing = this.props.subjects.find((s) => s.subjectId === subjectId);
    if (existing) {
      existing.grade = normalised;
      existing.ocrConfidence = ocrConfidence;
    } else {
      this.props.subjects.push({ subjectId, grade: normalised, customName: null, ocrConfidence, masteryLevel: null });
    }
    this.reopen();
  }

  /**
   * Replaces the whole subject list at once (the results form saves every row together). A row sent without
   * `masteryLevel` keeps the one the record has, so an app that does not know the field never erases it; null clears it.
   */
  replaceSubjects(subjects: ReadonlyArray<{ subjectId: string; grade: string; customName?: string | null; masteryLevel?: number | null }>): void {
    const seen = new Set<string>();
    const names = new Set<string>();
    const next: SubjectGrade[] = [];
    const held = new Map(this.props.subjects.map((s) => [s.subjectId, s.masteryLevel]));
    for (const { subjectId, grade, customName, masteryLevel } of subjects) {
      if (seen.has(subjectId)) throw new DomainError('duplicate_subject', 'Each subject can only be listed once');
      seen.add(subjectId);
      const name = customName?.trim().replace(/\s+/g, ' ') || null;
      if (name !== null) {
        if (name.length > MAX_CUSTOM_NAME) throw new DomainError('invalid_subject', `A subject name can have at most ${MAX_CUSTOM_NAME} characters`);
        if (names.has(name.toLocaleLowerCase())) throw new DomainError('duplicate_subject', 'Each subject can only be listed once');
        names.add(name.toLocaleLowerCase());
      }
      next.push({ subjectId, grade: this.validGrade(grade), customName: name, ocrConfidence: null, masteryLevel: this.validMastery(masteryLevel === undefined ? (held.get(subjectId) ?? null) : masteryLevel) });
    }
    this.props.subjects = next;
    this.reopen();
  }

  setExamYear(examYear: number | null): void {
    if (examYear !== null && (!Number.isInteger(examYear) || examYear < 2000 || examYear > 2100)) {
      throw new DomainError('invalid_record', 'Choose an exam year between 2000 and 2100');
    }
    if (examYear === this.props.examYear) return;
    this.props.examYear = examYear;
    this.reopen();
  }

  /** The form these results are for: 1–3 for school grades, 4–5 for SPM targets, nothing for any other record. */
  setFormLevel(formLevel: number | null): void {
    const { kind } = this.props;
    if (formLevel !== null) {
      const [low, high] = kind === 'school' ? [1, 3] : kind === 'target' ? [4, 5] : [0, -1];
      if (high < low) throw new DomainError('invalid_record', 'Only school grades and SPM targets are kept per form');
      if (!Number.isInteger(formLevel) || formLevel < low || formLevel > high) throw new DomainError('invalid_record', `Choose Form ${low} to ${high}`);
    }
    if (formLevel === this.props.formLevel) return;
    this.props.formLevel = formLevel;
    this.reopen();
  }

  /** CGPA, MUET, field, programme name and MQF level. Values that do not apply to this qualification are refused. */
  setResultDetails(details: ResultDetails): void {
    const q = this.props.qualification;
    const { cgpa, muetBand, fieldId } = details;
    const qualificationLevel = details.qualificationLevel ?? null;
    const stream = details.stream ?? null;
    const semesterGpas = details.semesterGpas?.length ? details.semesterGpas : null;
    if (semesterGpas && !hasSemesters(q)) throw new DomainError('invalid_record', `${q} results have no semesters`);
    if (semesterGpas && semesterGpas.length > MAX_SEMESTERS) throw new DomainError('invalid_record', `At most ${MAX_SEMESTERS} semesters`);
    if (semesterGpas?.some((g) => g !== null && (g < 0 || g > 4 || Math.round(g * 100) !== g * 100))) throw new DomainError('invalid_record', 'A semester GPA is a number from 0.00 to 4.00');
    if (stream !== null && q !== 'matriculation') throw new DomainError('invalid_record', 'Only matriculation has a stream');
    if (stream !== null && !(MatriculationStreams as readonly string[]).includes(stream)) throw new DomainError('invalid_record', 'Choose a matriculation stream from the list');
    const levels = qualificationLevelsFor(q);
    if (qualificationLevel !== null && !levels?.includes(qualificationLevel)) throw new DomainError('invalid_record', levels ? `Choose a level from ${levels.join(', ')}` : `${q} has no level to choose`);
    const programmeName = details.programmeName?.trim() || null;
    const customFieldName = details.customFieldName?.trim().replace(/\s+/g, ' ') || null;
    if (customFieldName !== null && fieldId !== null) throw new DomainError('invalid_record', 'Choose a field from the list or type one, not both');
    if (customFieldName !== null && customFieldName.length > 80) throw new DomainError('invalid_record', 'A field name can have at most 80 characters');
    if (cgpa !== null && !hasCgpa(q)) throw new DomainError('invalid_record', `${q.toUpperCase()} results have no CGPA`);
    if (cgpa !== null && (cgpa < 0 || cgpa > 4 || Math.round(cgpa * 100) !== cgpa * 100)) throw new DomainError('invalid_record', 'CGPA is a number from 0.00 to 4.00');
    if (muetBand !== null && (q === 'school' || q === 'spm')) throw new DomainError('invalid_record', 'MUET is recorded with results after SPM');
    if (muetBand !== null && !(MuetBands as readonly number[]).includes(muetBand)) throw new DomainError('invalid_record', 'Choose a MUET band from 1.0 to 5+');
    const necCode = details.necCode ?? null;
    if (necCode !== null && !NEC_CODE.test(necCode)) throw new DomainError('invalid_record', 'An NEC field has four digits');
    if ((fieldId !== null || customFieldName !== null || necCode !== null || programmeName !== null) && !hasProgramme(q)) throw new DomainError('invalid_record', 'Only a diploma or certificate has a field and programme name');
    if (programmeName !== null && programmeName.length > 120) throw new DomainError('invalid_record', 'A programme name can have at most 120 characters');
    const changed =
      cgpa !== this.props.cgpa ||
      muetBand !== this.props.muetBand ||
      fieldId !== this.props.fieldId ||
      customFieldName !== this.props.customFieldName ||
      necCode !== this.props.necCode ||
      programmeName !== this.props.programmeName ||
      qualificationLevel !== this.props.qualificationLevel ||
      stream !== this.props.stream ||
      JSON.stringify(semesterGpas) !== JSON.stringify(this.props.semesterGpas);
    Object.assign(this.props, { cgpa, muetBand, fieldId, customFieldName, necCode, programmeName, qualificationLevel, stream, semesterGpas });
    if (changed) this.reopen();
  }

  removeSubject(subjectId: string): void {
    const before = this.props.subjects.length;
    this.props.subjects = this.props.subjects.filter((s) => s.subjectId !== subjectId);
    if (this.props.subjects.length === before) throw new DomainError('not_found', 'That subject is not in this record');
    this.reopen();
  }

  /** SPM, school, STPM and A-Level need subjects; results with a CGPA need it; SKM and DKM need their level; matriculation its stream. */
  confirm(): void {
    const q = this.props.qualification;
    if (qualificationLevelsFor(q) && this.props.qualificationLevel === null) throw new DomainError('invalid_record', 'Choose the level before confirming');
    if (requiresSubjects(q) && this.props.subjects.length === 0) throw new DomainError('invalid_record', 'Add at least one subject before confirming');
    if (q === 'matriculation' && this.props.stream === null) throw new DomainError('invalid_record', 'Choose the matriculation stream before confirming');
    if (hasCgpa(q) && this.props.cgpa === null) throw new DomainError('invalid_record', 'Enter the CGPA before confirming');
    this.props.status = 'confirmed';
    this.props.confirmedAt = new Date();
    this.record(createEvent(Events.AcademicRecordConfirmed, { studentId: this.props.studentId, recordId: this.id }));
  }

  private validGrade(grade: string): string {
    const q = this.props.qualification;
    if (!hasSubjectGrades(q)) throw new DomainError('invalid_grade', `${q} results are recorded without subject grades`);
    const normalised = grade.trim().toUpperCase();
    if (!isValidGrade(q, normalised)) {
      throw new DomainError('invalid_grade', `"${grade}" is not a ${this.props.qualification.toUpperCase()} grade`);
    }
    return normalised;
  }

  private validMastery(level: number | null): number | null {
    if (level === null) return null;
    if (this.props.qualification !== 'school') throw new DomainError('invalid_record', 'Only Form 1 to 3 results have a Tahap Penguasaan');
    if (!Number.isInteger(level) || level < MASTERY_MIN || level > MASTERY_MAX) throw new DomainError('invalid_record', `Tahap Penguasaan is a whole number from ${MASTERY_MIN} to ${MASTERY_MAX}`);
    return level;
  }

  /** Any change after confirming needs the student to confirm again. */
  private reopen(): void {
    this.props.status = 'draft';
    this.props.confirmedAt = null;
  }
}
