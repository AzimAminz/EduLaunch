/** Grade scales, best grade first. Kept as data so admins can extend them later. */
export const GradeScales = {
  spm: ['A+', 'A', 'A-', 'B+', 'B', 'C+', 'C', 'D', 'E', 'G'],
  /** Form 1–3 school exams (PBD/UASA style letters). Never converted to SPM grades. */
  school: ['A', 'B', 'C', 'D', 'E', 'F'],
  stpm: ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'],
  a_level: ['A*', 'A', 'B', 'C', 'D', 'E'],
  /** Matriculation (KPM) and foundation courses: letter grades on the 4.00 point scale. Admins may adjust later. */
  matriculation: ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'E'],
  foundation: ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'E'],
} as const;

/** Qualifications recorded subject by subject, each with its own grade scale. */
export type Qualification = keyof typeof GradeScales;

export function isValidGrade(qualification: Qualification, grade: string): boolean {
  return (GradeScales[qualification] as readonly string[]).includes(grade);
}

/**
 * Tahap Penguasaan (TP) of a Form 1–3 subject in classroom assessment (PBD), 1 to 6, 6 the best. It is recorded beside
 * the exam grade and never converted to one: KPM sets some conditions on the grade, some on the TP.
 */
export const MASTERY_MIN = 1;
export const MASTERY_MAX = 6;
export const MasteryGrades = ['TP6', 'TP5', 'TP4', 'TP3', 'TP2', 'TP1'] as const;

/** The level a requirement's minimum names ("TP3" is 3), or null when the minimum is an exam grade. */
export function masteryLevelOf(minGrade: string | null | undefined): number | null {
  const match = /^TP([1-6])$/.exec(minGrade?.trim().toUpperCase() ?? '');
  return match ? Number(match[1]) : null;
}

/** The minimums a requirement can set on a subject: a grade of its exam or, for a Form 1–3 subject, a TP. */
export const minimumsFor = (qualification: Qualification): readonly string[] => (qualification === 'school' ? [...GradeScales.school, ...MasteryGrades] : GradeScales[qualification]);

/**
 * Every kind of result a student can record. Only SPM, school, STPM and A-Level have subject grades;
 * the others are judged on CGPA (PNGK), field of study and MUET, plus the student's basic SPM results.
 */
export const RecordQualifications = ['school', 'spm', 'stpm', 'a_level', 'matriculation', 'foundation', 'diploma', 'dvm', 'dkm', 'certificate', 'svm', 'skm'] as const;
export type RecordQualification = (typeof RecordQualifications)[number];

export const hasSubjectGrades = (qualification: RecordQualification): qualification is Qualification => qualification in GradeScales;

/**
 * Results that must list subjects to be saved. Matriculation and foundation subject grades are optional
 * (they matter for some degree requirements, e.g. "B in Biology"), but their CGPA is required.
 */
export const requiresSubjects = (qualification: RecordQualification) => ['school', 'spm', 'stpm', 'a_level'].includes(qualification);

/** Matriculation (KPM) streams: Science modules I–III, Engineering, Accounting, Professional Accounting. */
export const MatriculationStreams = ['science_1', 'science_2', 'science_3', 'engineering', 'accounting', 'professional_accounting'] as const;
export type MatriculationStream = (typeof MatriculationStreams)[number];

/**
 * After SPM, level "after certificate": Sijil Politeknik / Kolej Komuniti, Sijil Vokasional Malaysia (SVM)
 * or Sijil Kemahiran Malaysia (SKM, levels 1–3). These usually lead to a diploma.
 */
export const CertificateQualifications = ['certificate', 'svm', 'skm'] as const satisfies readonly RecordQualification[];

/**
 * After SPM, level "after pre-university / diploma": STPM, matriculation, foundation, A-Level, diploma,
 * Diploma Vokasional Malaysia (DVM) or Diploma Kemahiran Malaysia (DKM, level 4; DLKM, level 5). These lead to a degree.
 */
export const DegreeEntryQualifications = ['stpm', 'matriculation', 'foundation', 'a_level', 'diploma', 'dvm', 'dkm'] as const satisfies readonly RecordQualification[];

/** Every qualification after SPM (certificate stage, then degree-entry stage). */
export const HigherQualifications = [...CertificateQualifications, ...DegreeEntryQualifications] as const;
export type HigherQualification = (typeof HigherQualifications)[number];

/** Qualifications whose results include a CGPA (PNGK). A-Level is graded by subject; SKM by competency. */
export const hasCgpa = (qualification: RecordQualification) =>
  ['stpm', 'matriculation', 'foundation', 'diploma', 'dvm', 'dkm', 'certificate', 'svm'].includes(qualification);

/**
 * Qualifications tied to a programme: the field of study matters ("related field") and the programme has a name.
 * Foundation is one too ("Asasi Sains Hayat"); matriculation uses a fixed stream instead.
 */
export const ProgrammeQualifications = ['diploma', 'dvm', 'dkm', 'certificate', 'svm', 'skm', 'foundation'] as const satisfies readonly RecordQualification[];
export const hasProgramme = (qualification: RecordQualification) => (ProgrammeQualifications as readonly string[]).includes(qualification);

/** MQF levels a qualification can be at: SKM 1–3; DKM 4 or DLKM 5. Others have one level and record none. */
export const qualificationLevelsFor = (qualification: RecordQualification): number[] | null =>
  qualification === 'skm' ? [1, 2, 3] : qualification === 'dkm' ? [4, 5] : null;

/** Most subjects one record can hold. Some SPM candidates take 20 subjects; 30 leaves room. */
export const MAX_SUBJECTS_PER_RECORD = 30;

/**
 * Qualifications recorded semester by semester (GPA each semester, PNGS): matriculation runs 2 semesters
 * (1 year) or 4 (2 years); foundation usually 2, some universities 3, and studies can be extended.
 */
export const hasSemesters = (qualification: RecordQualification) => qualification === 'matriculation' || qualification === 'foundation';
export const MAX_SEMESTERS = 8;

/** MUET bands (1.0 to 5.0 in half bands, and 5+ stored as 5.5). */
export const MuetBands = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5] as const;
