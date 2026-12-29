import { randomUUID } from 'node:crypto';
import type { Database } from '@edulaunch/nest-kit';
import { and, eq, inArray, sql } from 'drizzle-orm';
import * as schema from '../../infrastructure/db/schema.js';
import { Program } from '../../modules/programmes/domain/program.js';
import { DrizzleProgramRepository } from '../../modules/programmes/infrastructure/drizzle-program.repository.js';
import { LINE_DEFAULTS, Requirement, type RequirementRule } from '../../modules/requirements/domain/requirement.js';
import { DrizzleRequirementRepository } from '../../modules/requirements/infrastructure/drizzle-requirement.repository.js';
import { SEED_PREPARED_BY } from '../seed-id.js';
import type { Form4Plan, ProgrammePlan, RuleDraft } from './plan.js';

const ROUTE = 'form3';
type Db = Database<typeof schema>;

export interface LoadReport {
  newInstitutions: string[];
  newProgrammes: string[];
  /** Drafts this loader wrote before, brought up to date. */
  updatedDrafts: string[];
  /** Published ones: the new version waits as a draft, students keep the old one. */
  proposedChanges: string[];
  /** Drafts an admin is working on, left alone although the official data differs. */
  leftToAdmin: string[];
  /** Kolej Vokasional courses in the catalogue that the portal no longer lists. Never removed here. */
  noLongerListed: string[];
  /** Courses whose conditions changed on the portal, so no requirement was written. */
  withoutRequirement: number;
}

/** What a requirement says, without IDs, to see whether two are the same. */
const said = (sourceUrl: string | null, rules: readonly RequirementRule[]) =>
  JSON.stringify([
    sourceUrl,
    [...rules]
      .sort((a, b) => a.orGroup - b.orGroup || a.position - b.position)
      .map((r) => [r.orGroup, r.conditionType, r.part, r.section, r.subjectId, r.subjectIds, r.minGrade, r.minValue, r.minCount, r.necCodes, r.officialText]),
  ]);

const ruleLines = (groups: RuleDraft[][]): RequirementRule[] =>
  groups.flatMap((group, g) => group.map((r, position) => ({ ...LINE_DEFAULTS, id: randomUUID(), subjectId: null, minGrade: null, minValue: null, ...r, subjectIds: [], necCodes: [], orGroup: g + 1, position })));

/**
 * Writes the choices after Form 3 as drafts, and never publishes. Running it again changes nothing. When the official
 * data changed: its own drafts are updated; a published programme gets a pending change and a published requirement a
 * new draft version, so students keep the old ones until an admin publishes; whatever an admin edited since the data
 * was collected, or is editing now, stays theirs.
 */
export class Form4Loader {
  constructor(private readonly db: Db) {}

  /** All of it or nothing. With `check`, everything is undone at the end and only the report is kept. */
  async run(plan: Form4Plan, { check = false } = {}): Promise<LoadReport> {
    const report: LoadReport = { newInstitutions: [], newProgrammes: [], updatedDrafts: [], proposedChanges: [], leftToAdmin: [], noLongerListed: [], withoutRequirement: 0 };
    const undo = new Error('check only');
    try {
      await this.db.transaction(async (tx) => {
        await this.write(tx as unknown as Db, plan, report);
        if (check) throw undo;
      });
    } catch (err) {
      if (err !== undo) throw err;
    }
    return report;
  }

  private async write(db: Db, plan: Form4Plan, report: LoadReport): Promise<void> {
    const institutionIds = await this.institutions(db, plan, report);
    const programmes = new DrizzleProgramRepository(db);
    const requirements = new DrizzleRequirementRepository(db);
    for (const item of plan.programmes) {
      const outcomes = [await this.programme(db, programmes, { ...item, institutionId: institutionIds.get(item.institutionId)! })];
      if (item.requirement) outcomes.push(await this.requirement(db, requirements, item, item.requirement));
      else report.withoutRequirement += 1;
      const list = (['newProgrammes', 'leftToAdmin', 'proposedChanges', 'updatedDrafts'] as const).filter((o) => outcomes.includes(o));
      // A new programme's requirement is new as well: one line in the report.
      for (const o of list[0] === 'newProgrammes' ? list.slice(0, 1) : list) report[o].push(item.label);
    }
    report.noLongerListed = await this.gone(db, plan);
  }

  /** Adds the institutions that are missing. One already there (this loader's, or an admin's with the same name) is used as it is. */
  private async institutions(db: Db, plan: Form4Plan, report: LoadReport): Promise<Map<string, string>> {
    const t = schema.institutions;
    const existing = await db.select({ id: t.id, name: t.name }).from(t);
    const ids = new Map<string, string>();
    for (const i of plan.institutions) {
      const same = existing.find((e) => e.id === i.id) ?? existing.find((e) => e.name.trim().toLowerCase() === i.name.toLowerCase());
      if (!same) {
        await db.insert(t).values(i);
        report.newInstitutions.push(i.name);
      }
      ids.set(i.id, same?.id ?? i.id);
    }
    return ids;
  }

  private async programme(db: Db, repo: DrizzleProgramRepository, item: ProgrammePlan): Promise<keyof LoadReport | null> {
    const details = { ...item.details, institutionId: item.institutionId };
    const current = await repo.findById(item.id);
    const wanted = Program.create(item.id, details, SEED_PREPARED_BY);
    if (!current) {
      await repo.save(wanted);
      await repo.replaceEntryRoutes(item.id, [{ entryRoute: ROUTE, sourceCategory: null }]);
      return 'newProgrammes';
    }
    if (current.status === 'archived') return null;
    const now = current.toSnapshot();
    const published = current.status === 'published';
    // Only what this data supplies: careers, campuses and the rest are the admin's.
    const values = (from: object) => JSON.stringify(Object.keys(item.details).map((k) => { const v = (from as Record<string, unknown>)[k]; return Array.isArray(v) ? [...v].sort() : v; }));
    if (values(now.pending?.details ?? now) === values(wanted.toSnapshot())) return null;
    if (published && (await this.changedAt(db, item.id)) >= item.collectedAt) return null;
    if ((published ? (now.pending?.preparedBy ?? SEED_PREPARED_BY) : now.preparedBy) !== SEED_PREPARED_BY) return 'leftToAdmin';
    current.edit(SEED_PREPARED_BY, item.details);
    await repo.save(current);
    return published ? 'proposedChanges' : 'updatedDrafts';
  }

  private async requirement(db: Db, repo: DrizzleRequirementRepository, item: ProgrammePlan, wanted: NonNullable<ProgrammePlan['requirement']>): Promise<keyof LoadReport | null> {
    // An archived programme keeps its past; nothing new is prepared for it.
    const [programme] = await db.select({ status: schema.programs.publishStatus }).from(schema.programs).where(eq(schema.programs.id, item.id));
    if (programme?.status === 'archived') return null;
    const input = { sourceUrl: wanted.sourceUrl, rules: ruleLines(wanted.rules) };
    const draft = Requirement.draft(randomUUID(), { ...input, programId: item.id, entryRoute: ROUTE, versionNo: await repo.nextVersionNo(item.id, ROUTE, null), preparedBy: SEED_PREPARED_BY });
    const same = (r: Requirement) => said(r.sourceUrl, r.rules) === said(draft.sourceUrl, draft.rules);

    const open = await repo.findOpen(item.id, ROUTE, null);
    if (open) {
      if (same(open)) return null;
      if (open.preparedBy !== SEED_PREPARED_BY) return 'leftToAdmin';
      open.edit(SEED_PREPARED_BY, input);
      await repo.save(open);
      return 'updatedDrafts';
    }
    const live = await repo.findLatestPublished(item.id, ROUTE, null);
    if (live) {
      const t = schema.requirements;
      const [row] = await db.select({ at: t.updatedAt }).from(t).where(eq(t.id, live.id));
      if (same(live) || row!.at >= item.collectedAt) return null;
    }
    await repo.save(draft);
    return live ? 'proposedChanges' : 'updatedDrafts';
  }

  private async changedAt(db: Db, id: string): Promise<Date> {
    const [row] = await db.select({ at: schema.programs.updatedAt }).from(schema.programs).where(eq(schema.programs.id, id));
    return row!.at;
  }

  private async gone(db: Db, plan: Form4Plan): Promise<string[]> {
    // A plan with the schools only says nothing about the portal's courses.
    if (!plan.institutions.some((i) => i.type === 'vocational_college')) return [];
    const { programs, institutions } = schema;
    const listed = new Set(plan.programmes.map((p) => p.id));
    const rows = await db
      .select({ id: programs.id, name: programs.name, institution: sql<string>`coalesce(${institutions.shortName}, ${institutions.name})` })
      .from(programs)
      .innerJoin(institutions, eq(institutions.id, programs.institutionId))
      .where(and(eq(institutions.type, 'vocational_college'), eq(programs.studyLevel, 'form4_stream'), inArray(programs.publishStatus, ['draft', 'in_review', 'returned', 'published'])))
      .orderBy(institutions.name, programs.name);
    return rows.filter((r) => !listed.has(r.id)).map((r) => `${r.institution}: ${r.name}`);
  }
}
