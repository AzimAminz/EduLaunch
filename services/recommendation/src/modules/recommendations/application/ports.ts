import type { Caller } from '@edulaunch/nest-kit';
import type { EntryRoute, ProgramSummary, PublishedRequirement, StudentSnapshot, StudyLevel } from '@edulaunch/contracts';
import type { Riasec } from '../domain/scoring.js';
import type { StudentOutlook } from '../domain/outlook.js';
import type { RecommendationItem } from '../domain/recommendation-list.js';

/** What this service needs from the catalogue service. */
export abstract class CatalogueGateway {
  abstract programmesAt(levels: StudyLevel[]): Promise<ProgramSummary[]>;
  /** One published programme; null when there is none (a draft, or a wrong id). */
  abstract programme(id: string): Promise<ProgramSummary | null>;
  /** Every route's requirements, or only those of the routes given. */
  abstract publishedRequirements(programIds: string[], entryRoutes?: EntryRoute[]): Promise<PublishedRequirement[]>;
  abstract subjectNames(): Promise<Map<string, string>>;
  /** Every subject with the exam it belongs to. */
  abstract subjects(): Promise<Array<{ id: string; name: string; nameEn: string | null; qualification: string }>>;
  /** NEC field (4 digits) -> the broad field it belongs to, for "diploma in a related field" lines. */
  abstract necFields(): Promise<Map<string, string | null>>;
  /** The broad fields of study: their RIASEC profile and English name (field relations are keyed by it). */
  abstract fields(): Promise<Array<{ id: string; nameEn: string | null; riasecWeights: Riasec | null }>>;
  /** Which field each exploration activity belongs to. */
  abstract activityFields(): Promise<Map<string, string>>;
}

/**
 * Compares the meaning of short texts (programme names) with a language model that runs on this server. Null when
 * no model is available, so recommendations still work without it (field matching alone).
 */
export abstract class TextEmbedder {
  /** Cosine similarity of the query to each passage, in order. */
  abstract similarity(query: string, passages: string[]): Promise<number[] | null>;
}

/** A skills course (SKM level 1 to 3, DKM 4, DLKM 5) JPK's accredited centres offer now, whoever teaches it. */
export interface SkillsCourse {
  name: string;
  level: number;
  centres: number;
  /** The field of study it belongs to; null when none fits, or it was not placed yet. */
  field: string | null;
}

export interface SkillsList {
  /** When JPK's list was last read; null when it never was. */
  readAt: string | null;
  courses: SkillsCourse[];
  /** The field of study of Kolej Vokasional courses, by name. */
  colleges: Array<{ name: string; field: string | null }>;
  /** The other fields a published diploma or certificate (programme), or a skills or vocational course, prepares for. */
  related: Array<{ kind: 'programme' | 'course'; name: string; fields: string[] }>;
}
export const NO_SKILLS: SkillsList = { readAt: null, courses: [], colleges: [], related: [] };

/** What this service needs from the content service, which reads JPK's list. */
export abstract class SkillsGateway {
  abstract skills(): Promise<SkillsList>;
}

/** What this service needs from the profile service. */
export abstract class ProfileGateway {
  abstract studentIdFor(caller: Caller): Promise<string>;
  abstract snapshot(studentId: string): Promise<StudentSnapshot>;
}

export abstract class RecommendationStore {
  /** Replaces the list, and the summary of every programme checked that the statistics read. */
  abstract replaceFor(studentId: string, items: RecommendationItem[], outlook: StudentOutlook): Promise<void>;
  abstract listFor(studentId: string): Promise<RecommendationItem[]>;
  /** When the student's list was last worked out and with which scoring; null when there is none. */
  abstract status(studentId: string): Promise<{ generatedAt: Date; scoringVersion: number } | null>;
  /** Every kept list is out of date: each is worked out again on that student's next visit. */
  abstract markAllStale(): Promise<void>;
  /** Removes everything kept for a student (they deleted their account). */
  abstract forget(studentId: string): Promise<void>;
}
