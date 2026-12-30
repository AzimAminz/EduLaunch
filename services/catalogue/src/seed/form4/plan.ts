import type { ConditionType, InstitutionType, RequirementPart, StudyLevel } from '@edulaunch/contracts';

/** One requirement line as the Form 4 data writes it; the loader adds IDs and order. Groups are ANDed, lines in a group are alternatives. */
export interface RuleDraft {
  conditionType: ConditionType;
  part: RequirementPart;
  officialText: string;
  section?: string;
  subjectId?: string;
  minGrade?: string;
}

/** An institution to add when the catalogue does not have it yet. */
export interface InstitutionPlan {
  id: string;
  name: string;
  shortName: string;
  type: InstitutionType;
  websiteUrl: string | null;
}

/** One choice after Form 3, with the condition lines and where each came from. */
export interface ProgrammePlan {
  id: string;
  institutionId: string;
  /** For the report: "KV: Bakeri dan Pastri". */
  label: string;
  details: {
    name: string;
    studyLevel: Extract<StudyLevel, 'form4_stream'>;
    durationSemesters: number;
    fieldIds: string[];
    internalCode?: string;
    campuses?: string[];
    hasInterview: boolean;
    isStem: boolean;
    isTvet: boolean;
    note: string;
    sourceUrl: string;
  };
  /** Null when the official conditions changed and the rules have not been reread: the requirement is left alone. */
  requirement: { sourceUrl: string; rules: RuleDraft[][] } | null;
  /** When the official source was read; anything an admin changed after that is newer than this data. */
  collectedAt: Date;
}

export interface Form4Plan {
  institutions: InstitutionPlan[];
  programmes: ProgrammePlan[];
}
