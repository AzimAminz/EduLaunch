import { Injectable, Logger } from '@nestjs/common';
import { MalaysianStates, type StudentGroup } from '@edulaunch/contracts';
import { GenerateRecommendations, TARGET_LEVELS } from '../../recommendations/application/generate-recommendations.use-case.js';
import { buildInsights, type Filters, type Subject } from '../domain/insights.js';
import { InsightSources, InsightStore } from './ports.js';

const LEVEL_OF: Partial<Record<StudentGroup, keyof typeof TARGET_LEVELS>> = { f1: 'form1_3', f2: 'form1_3', f3: 'form1_3', f45: 'form4_5', spm: 'after_spm', spm_eq: 'after_certificate', stpm: 'after_preu', stpm_eq: 'after_preu' };

@Injectable()
export class InsightsService {
  private readonly logger = new Logger(InsightsService.name);
  private refreshing: { done: number; total: number; failed: number } | null = null;

  constructor(
    private readonly sources: InsightSources,
    private readonly store: InsightStore,
    private readonly generate: GenerateRecommendations,
  ) {}

  async overview(filters: Filters) {
    const [catalogue, facts, outlooks] = await Promise.all([this.sources.catalogue(), this.sources.students(), this.store.outlooks()]);
    const subjects = new Map(catalogue.subjects.map((s) => [s.id, s]));
    const people: Subject[] = facts.map((f) => ({ facts: f, kept: outlooks.get(f.studentId) ?? null }));
    // A group is set against the programmes it could go on to.
    const level = filters.group && LEVEL_OF[filters.group];
    const programmes = level ? catalogue.programmes.filter((p) => TARGET_LEVELS[level].includes(p.studyLevel)) : catalogue.programmes;
    const insights = buildInsights(people, filters, catalogue.fields.map((f) => f.id), programmes, MalaysianStates);
    const programmeOf = new Map(catalogue.programmes.map((p) => [p.id, p]));
    const institutionOf = new Map(catalogue.institutions.map((i) => [i.id, i]));
    return {
      ...insights,
      fields: catalogue.fields.map(({ id, name, nameEn }) => ({ id, name, nameEn })),
      blockers: {
        ...insights.blockers,
        data: insights.blockers.data?.map((b) => {
          const subject = subjects.get(b.key);
          return { ...b, subject: subject ? { name: subject.name, nameEn: subject.nameEn } : null };
        }) ?? null,
      },
      excellent: {
        ...insights.excellent,
        data: insights.excellent.data && {
          ...insights.excellent.data,
          programmes: insights.excellent.data.programmes.map((p) => {
            const programme = programmeOf.get(p.id)!;
            const at = programme.institutionId ? institutionOf.get(programme.institutionId) : undefined;
            return { ...p, name: programme.name, institution: at ? (at.shortName ?? at.name) : null };
          }),
        },
      },
      refreshing: this.refreshing,
    };
  }

  /**
   * Works out again every list that is out of date or missing, one student at a time so the services keep up.
   * Runs after the answer; `overview` tells how far it is.
   */
  async refresh(): Promise<{ total: number }> {
    if (this.refreshing) return { total: this.refreshing.total };
    // Taken before the first await, so two clicks never start two runs.
    const run = (this.refreshing = { done: 0, total: 0, failed: 0 });
    let due: string[];
    try {
      const [facts, outlooks] = await Promise.all([this.sources.students(), this.store.outlooks()]);
      due = facts.filter((f) => f.group !== 'none' && !outlooks.get(f.studentId)?.isFresh).map((f) => f.studentId);
    } catch (err) {
      this.refreshing = null;
      throw err;
    }
    run.total = due.length;
    void (async () => {
      for (const studentId of due) {
        try {
          await this.generate.execute({ studentId });
        } catch (err) {
          run.failed += 1;
          this.logger.warn(`Recommendations not refreshed for one student: ${(err as Error).message}`);
        }
        run.done += 1;
      }
      this.refreshing = null;
    })();
    return { total: due.length };
  }
}
