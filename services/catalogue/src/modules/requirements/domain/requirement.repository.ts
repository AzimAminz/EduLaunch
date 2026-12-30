import type { Requirement } from './requirement.js';

export abstract class RequirementRepository {
  abstract findById(id: string): Promise<Requirement | null>;
  /** Latest published version per programme and entry route. */
  abstract findPublished(programIds: string[], entryRoutes?: string[]): Promise<Requirement[]>;
  /** Versions are counted per programme, route and official candidate category (null: written without one). */
  abstract nextVersionNo(programId: string, entryRoute: string, sourceCategory: string | null): Promise<number>;
  abstract save(requirement: Requirement): Promise<void>;
  abstract delete(id: string): Promise<void>;
  /** Every version of this programme that is not published yet, on any route. */
  abstract findOpenOf(programId: string): Promise<Requirement[]>;
  /** The version not published yet for this programme and route (at most one at a time). */
  abstract findOpen(programId: string, entryRoute: string, sourceCategory: string | null): Promise<Requirement | null>;
  abstract findLatestPublished(programId: string, entryRoute: string, sourceCategory: string | null): Promise<Requirement | null>;
  abstract programExists(programId: string): Promise<boolean>;
  /** Each known subject ID with its qualification (spm, stpm…), which decides its grade scale. */
  abstract subjectQualifications(ids: string[]): Promise<Map<string, string>>;
  /** The NEC codes among these that exist in the catalogue. */
  abstract knownNecCodes(codes: string[]): Promise<Set<string>>;
  /** Each programme's institution (null for a Form 4 stream); programmes that do not exist are left out. */
  abstract institutionsOf(programIds: string[]): Promise<Map<string, string | null>>;
}
