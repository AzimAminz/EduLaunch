import { Injectable, Logger } from '@nestjs/common';
import type { UseCase } from '@edulaunch/ddd';
import type { Caller } from '@edulaunch/nest-kit';
import { studyField, type StudyLevel } from '@edulaunch/contracts';
import { relativeSimilarity } from '../../recommendations/domain/continuity.js';
import { CatalogueGateway, NO_SKILLS, ProfileGateway, SkillsGateway, TextEmbedder } from '../../recommendations/application/ports.js';
import { CatalogueIndex } from '../domain/catalogue-index.js';
import type { UnverifiedQualification } from '../domain/progression.js';
import { RoadmapBuilder, type Meaning, type Roadmap } from '../domain/roadmap.js';

const LEVELS: StudyLevel[] = ['form4_stream', 'certificate', 'foundation', 'diploma', 'degree'];
/** A safety net only: a published change clears the index at once (see RecomputeOnChange). */
const MAX_AGE_MS = 10 * 60_000;
/** Without the skills courses (their service is down, or has not read them yet) it is soon tried again. */
const INCOMPLETE_AGE_MS = 60_000;

/**
 * The whole published catalogue arranged by field, kept in memory: every roadmap needs all of it, and reading some
 * 1,400 programmes with their requirements for each visit would be slow for everyone.
 */
@Injectable()
export class RoadmapCatalogue {
  private readonly logger = new Logger(RoadmapCatalogue.name);
  private kept: { until: number; index: Promise<CatalogueIndex> } | null = null;

  constructor(
    private readonly catalogue: CatalogueGateway,
    private readonly skills: SkillsGateway,
  ) {}

  /** One reading at a time, shared by whoever asks meanwhile; a failed one is not kept. */
  index(): Promise<CatalogueIndex> {
    if (this.kept && Date.now() < this.kept.until) return this.kept.index;
    const entry = { until: Date.now() + MAX_AGE_MS, index: this.read(() => (entry.until = Date.now() + INCOMPLETE_AGE_MS)) };
    this.kept = entry;
    entry.index.catch(() => {
      if (this.kept === entry) this.kept = null;
    });
    return entry.index;
  }

  clear(): void {
    this.kept = null;
  }

  private async read(incomplete: () => void): Promise<CatalogueIndex> {
    const programmes = await this.catalogue.programmesAt(LEVELS);
    const [requirements, subjects, fields, necFields, skills] = await Promise.all([
      this.catalogue.publishedRequirements(programmes.map((p) => p.id)),
      this.catalogue.subjects(),
      this.catalogue.fields(),
      this.catalogue.necFields(),
      // The roadmap stands without the skills courses; those stops then say where to look instead.
      this.skills.skills().catch((error: unknown) => {
        this.logger.warn(`Skills courses unavailable: ${String(error)}`);
        return NO_SKILLS;
      }),
    ]);
    if (!skills.courses.length) incomplete();
    return new CatalogueIndex({ programmes, requirements, subjects, fields, necFields, skills });
  }
}

/** "Roadmap saya": from where the student is now to a field of study and the work after it. */
@Injectable()
export class GetRoadmap implements UseCase<{ caller: Caller; field: string | null; viewAs: UnverifiedQualification | null }, Roadmap> {
  private readonly logger = new Logger(GetRoadmap.name);

  constructor(
    private readonly profile: ProfileGateway,
    private readonly catalogue: CatalogueGateway,
    private readonly kept: RoadmapCatalogue,
    private readonly embedder: TextEmbedder,
  ) {}

  async execute({ caller, field, viewAs }: { caller: Caller; field: string | null; viewAs: UnverifiedQualification | null }): Promise<Roadmap> {
    const studentId = await this.profile.studentIdFor(caller);
    const [own, index] = await Promise.all([this.profile.snapshot(studentId), this.kept.index()]);
    // Looking at another qualification's path: the student's own results say nothing about it.
    const snapshot = viewAs ? { ...own, educationLevel: 'after_spm' as const, higherQualification: null, grades: [], cgpa: null, muetBand: null, priorStudy: null, isTargetBased: false } : own;
    const activityFields = snapshot.activityRatings?.length ? await this.catalogue.activityFields() : new Map<string, string>();

    const priorName = ['after_certificate', 'after_preu'].includes(snapshot.educationLevel) ? (snapshot.priorStudy?.programmeName ?? snapshot.priorStudy?.fieldName ?? null) : null;
    const degrees = index.data.programmes.filter((p) => p.studyLevel === 'degree');
    const meaning: Meaning = {
      prior: priorName ? await this.similar(priorName, degrees) : new Map(),
      courses: new Map(),
    };
    const build = (key: string | null, m: Meaning) => new RoadmapBuilder(index, snapshot, { viewAs, activityFields }, m).build(key);
    const roadmap = build(field, meaning);
    if (snapshot.educationLevel !== 'form1_3' || !roadmap.selected) return roadmap;
    // Courses already placed in a field need no guessing.
    if (index.collegesPlaced) return roadmap;
    // Kolej Vokasional courses are matched to the field by meaning ("Teknologi Kimpalan" for mechanical engineering).
    const courses = await this.similar(studyField(roadmap.selected.key)!.ms, index.collegeCourses);
    return courses.size ? build(roadmap.selected.key, { ...meaning, courses }) : roadmap;
  }

  private async similar(query: string, programmes: Array<{ id: string; name: string }>): Promise<Map<string, number>> {
    try {
      const raw = await this.embedder.similarity(query, programmes.map((p) => p.name));
      return raw ? new Map(relativeSimilarity(raw).map((value, i) => [programmes[i]!.id, value])) : new Map();
    } catch (error) {
      // The model only sharpens the order; the roadmap stands without it.
      this.logger.warn(`Text model unavailable: ${String(error)}`);
      return new Map();
    }
  }
}
