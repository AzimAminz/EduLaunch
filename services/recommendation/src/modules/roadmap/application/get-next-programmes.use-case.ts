import { Injectable, Logger } from '@nestjs/common';
import type { UseCase } from '@edulaunch/ddd';
import type { Caller } from '@edulaunch/nest-kit';
import { relativeSimilarity } from '../../recommendations/domain/continuity.js';
import { ProfileGateway, TextEmbedder } from '../../recommendations/application/ports.js';
import { namesAt, nextProgrammes, type Before, type NextProgrammes } from '../domain/next-programmes.js';
import type { Qualification } from '../domain/progression.js';
import { stageOf } from '../domain/roadmap.js';
import { RoadmapCatalogue } from './get-roadmap.use-case.js';

/** After one programme is chosen, which ones of the next level follow on from it. */
@Injectable()
export class GetNextProgrammes implements UseCase<{ caller: Caller; field: string; before: Before; to: Qualification }, NextProgrammes & { after: string | null }> {
  private readonly logger = new Logger(GetNextProgrammes.name);

  constructor(
    private readonly profile: ProfileGateway,
    private readonly kept: RoadmapCatalogue,
    private readonly embedder: TextEmbedder,
  ) {}

  async execute({ caller, field, before, to }: { caller: Caller; field: string; before: Before; to: Qualification }): Promise<NextProgrammes & { after: string | null }> {
    const index = await this.kept.index();
    const data = index.fieldsOfStudy.get(field);
    if (!data) return { close: [], refused: [], after: null };
    const name = before.name ?? (await this.studied(caller, before.qualification));
    const names = [...namesAt(index, data, to).keys()];
    return { ...nextProgrammes(index, data, { ...before, name }, to, name ? await this.meaning(name, names) : new Map()), after: name };
  }

  /** What a student who already holds this qualification studied for it, from their own record. */
  private async studied(caller: Caller, qualification: Qualification): Promise<string | null> {
    const own = await this.profile.snapshot(await this.profile.studentIdFor(caller));
    return stageOf(own) === qualification ? (own.priorStudy?.programmeName ?? null) : null;
  }

  private async meaning(query: string, names: string[]): Promise<Map<string, number>> {
    try {
      const raw = await this.embedder.similarity(query, names);
      return raw ? new Map(relativeSimilarity(raw).map((value, i) => [names[i]!, value])) : new Map();
    } catch (error) {
      this.logger.warn(`Text model unavailable: ${String(error)}`);
      return new Map();
    }
  }
}
