import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE, type Database } from '@edulaunch/nest-kit';
import { and, desc, eq, inArray, isNull, max, type SQL } from 'drizzle-orm';
import * as schema from '../../../infrastructure/db/schema.js';
import { Requirement, type ReviewStatus } from '../domain/requirement.js';
import { RequirementRepository } from '../domain/requirement.repository.js';

const { requirements, requirementConditions, conditionSubjects, conditionNecs, necFields, programs, subjects } = schema;
type RequirementRow = typeof requirements.$inferSelect;
type RuleRow = typeof requirementConditions.$inferSelect & { subjectIds: string[]; necCodes: string[] };

/** One programme's requirements for one route and candidate category. */
const keyOf = (programId: string, entryRoute: string, sourceCategory: string | null): SQL =>
  and(eq(requirements.programId, programId), eq(requirements.entryRoute, entryRoute), sourceCategory === null ? isNull(requirements.sourceCategory) : eq(requirements.sourceCategory, sourceCategory))!;

/** Lines that name one subject (the rest name a list, or none). */
const ONE_SUBJECT = new Set(['min_grade', 'key_subject']);

/** Rows by the value they share, in their order. */
function groupBy<T>(rows: T[], keyOf: (row: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = out.get(key);
    if (group) group.push(row);
    else out.set(key, [row]);
  }
  return out;
}

@Injectable()
export class DrizzleRequirementRepository extends RequirementRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database<typeof schema>) {
    super();
  }

  async findById(id: string): Promise<Requirement | null> {
    const [row] = await this.db.select().from(requirements).where(eq(requirements.id, id)).limit(1);
    if (!row) return null;
    return this.toDomain(row, await this.conditionsOf([id]));
  }

  async findPublished(programIds: string[], entryRoutes?: string[]): Promise<Requirement[]> {
    if (programIds.length === 0 || entryRoutes?.length === 0) return [];
    const rows = await this.db
      .selectDistinctOn([requirements.programId, requirements.entryRoute, requirements.sourceCategory])
      .from(requirements)
      .where(and(inArray(requirements.programId, programIds), eq(requirements.reviewStatus, 'published'), entryRoutes ? inArray(requirements.entryRoute, entryRoutes) : undefined))
      .orderBy(requirements.programId, requirements.entryRoute, requirements.sourceCategory, desc(requirements.versionNo));
    if (rows.length === 0) return [];
    const rules = groupBy(await this.conditionsOf(rows.map((r) => r.id)), (x) => x.requirementId);
    return rows.map((r) => this.toDomain(r, rules.get(r.id) ?? []));
  }

  /** The lines of these requirements in order, each with the subjects (condition_subject) and NEC fields (condition_nec) it names. */
  private async conditionsOf(requirementIds: string[]): Promise<RuleRow[]> {
    const rows = await this.db
      .select()
      .from(requirementConditions)
      .where(inArray(requirementConditions.requirementId, requirementIds))
      .orderBy(requirementConditions.orGroup, requirementConditions.position, requirementConditions.id);
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [links, necs] = await Promise.all([
      this.db.select().from(conditionSubjects).where(inArray(conditionSubjects.conditionId, ids)).orderBy(conditionSubjects.position),
      this.db.select().from(conditionNecs).where(inArray(conditionNecs.conditionId, ids)).orderBy(conditionNecs.position),
    ]);
    // Looked up, not searched: a hundred programmes have thousands of lines.
    const subjectsOf = groupBy(links, (l) => l.conditionId);
    const necsOf = groupBy(necs, (l) => l.conditionId);
    return rows.map((r) => ({
      ...r,
      subjectIds: (subjectsOf.get(r.id) ?? []).map((l) => l.subjectId),
      necCodes: (necsOf.get(r.id) ?? []).map((l) => l.necCode),
    }));
  }

  async nextVersionNo(programId: string, entryRoute: string, sourceCategory: string | null): Promise<number> {
    const [row] = await this.db.select({ v: max(requirements.versionNo) }).from(requirements).where(keyOf(programId, entryRoute, sourceCategory));
    return (row?.v ?? 0) + 1;
  }

  async save(req: Requirement): Promise<void> {
    const s = req.toSnapshot();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(requirements)
        .values({
          id: s.id,
          programId: s.programId,
          entryRoute: s.entryRoute,
          versionNo: s.versionNo,
          sourceUrl: s.sourceUrl,
          sourceCategory: s.sourceCategory,
          preparedBy: s.preparedBy,
          approvedBy: s.approvedBy,
          reviewStatus: s.status,
          returnReason: s.returnReason,
        })
        .onConflictDoUpdate({
          target: requirements.id,
          set: { sourceUrl: s.sourceUrl, sourceCategory: s.sourceCategory, preparedBy: s.preparedBy, approvedBy: s.approvedBy, reviewStatus: s.status, returnReason: s.returnReason, updatedAt: new Date() },
        });
      await tx.delete(requirementConditions).where(eq(requirementConditions.requirementId, s.id));
      if (s.rules.length) {
        await tx.insert(requirementConditions).values(
          s.rules.map((r) => ({
            id: r.id,
            requirementId: s.id,
            orGroup: r.orGroup,
            conditionType: r.conditionType,
            minGrade: r.minGrade,
            minValue: r.minValue === null ? null : String(r.minValue),
            officialText: r.officialText,
            part: r.part,
            section: r.section,
            minCount: r.minCount,
            position: r.position,
          })),
        );
        const links = s.rules.flatMap((r) => (r.subjectId ? [r.subjectId] : r.subjectIds).map((subjectId, position) => ({ conditionId: r.id, subjectId, position })));
        if (links.length) await tx.insert(conditionSubjects).values(links).onConflictDoNothing();
        const necs = s.rules.flatMap((r) => r.necCodes.map((necCode, position) => ({ conditionId: r.id, necCode, position })));
        if (necs.length) await tx.insert(conditionNecs).values(necs).onConflictDoNothing();
      }
    });
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(requirements).where(eq(requirements.id, id));
  }

  async findOpenOf(programId: string): Promise<Requirement[]> {
    const rows = await this.db
      .select()
      .from(requirements)
      .where(and(eq(requirements.programId, programId), inArray(requirements.reviewStatus, ['draft', 'returned', 'in_review'])))
      .orderBy(requirements.versionNo);
    if (rows.length === 0) return [];
    const rules = groupBy(await this.conditionsOf(rows.map((r) => r.id)), (x) => x.requirementId);
    return rows.map((r) => this.toDomain(r, rules.get(r.id) ?? []));
  }

  async findOpen(programId: string, entryRoute: string, sourceCategory: string | null): Promise<Requirement | null> {
    const [row] = await this.db
      .select({ id: requirements.id })
      .from(requirements)
      .where(and(keyOf(programId, entryRoute, sourceCategory), inArray(requirements.reviewStatus, ['draft', 'returned', 'in_review'])))
      .limit(1);
    return row ? this.findById(row.id) : null;
  }

  async findLatestPublished(programId: string, entryRoute: string, sourceCategory: string | null): Promise<Requirement | null> {
    const [row] = await this.db
      .select({ id: requirements.id })
      .from(requirements)
      .where(and(keyOf(programId, entryRoute, sourceCategory), eq(requirements.reviewStatus, 'published')))
      .orderBy(desc(requirements.versionNo))
      .limit(1);
    return row ? this.findById(row.id) : null;
  }

  async programExists(programId: string): Promise<boolean> {
    const [row] = await this.db.select({ id: programs.id }).from(programs).where(eq(programs.id, programId)).limit(1);
    return !!row;
  }

  async institutionsOf(programIds: string[]): Promise<Map<string, string | null>> {
    if (programIds.length === 0) return new Map();
    const rows = await this.db.select({ id: programs.id, institutionId: programs.institutionId }).from(programs).where(inArray(programs.id, programIds));
    return new Map(rows.map((r) => [r.id, r.institutionId]));
  }

  async knownNecCodes(codes: string[]): Promise<Set<string>> {
    if (codes.length === 0) return new Set();
    const rows = await this.db.select({ code: necFields.code }).from(necFields).where(inArray(necFields.code, codes));
    return new Set(rows.map((r) => r.code));
  }

  async subjectQualifications(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db.select({ id: subjects.id, qualification: subjects.qualification }).from(subjects).where(inArray(subjects.id, ids));
    return new Map(rows.map((r) => [r.id, r.qualification]));
  }

  private toDomain(row: RequirementRow, rules: RuleRow[]): Requirement {
    return Requirement.restore(row.id, {
      programId: row.programId,
      entryRoute: row.entryRoute,
      versionNo: row.versionNo,
      sourceUrl: row.sourceUrl,
      sourceCategory: row.sourceCategory,
      preparedBy: row.preparedBy,
      approvedBy: row.approvedBy,
      status: row.reviewStatus as ReviewStatus,
      returnReason: row.returnReason,
      rules: rules.map((r) => ({
        id: r.id,
        orGroup: r.orGroup,
        conditionType: r.conditionType,
        subjectId: ONE_SUBJECT.has(r.conditionType) ? (r.subjectIds[0] ?? null) : null,
        minGrade: r.minGrade,
        minValue: r.minValue === null ? null : Number(r.minValue),
        officialText: r.officialText,
        part: r.part === 'general' ? 'general' : 'special',
        section: r.section,
        subjectIds: ONE_SUBJECT.has(r.conditionType) ? [] : r.subjectIds,
        minCount: r.minCount,
        necCodes: r.necCodes,
        position: r.position,
      })),
    });
  }
}
