import { Injectable } from '@nestjs/common';
import type { UseCase } from '@edulaunch/ddd';
import type { Caller } from '@edulaunch/nest-kit';
import type { StudyLevel } from '@edulaunch/contracts';
import { CatalogueGateway, ProfileGateway } from '../../recommendations/application/ports.js';
import { EligibilityEngine } from '../domain/eligibility-engine.js';
import { bestOf, requirementsFor } from '../domain/entry-route.js';
import { closeness, findPathways, stepLevels, type Pathways } from '../domain/pathways.js';

/**
 * Other ways into a programme for the signed-in student.
 * - unavailable: the programme is not published;
 * - no_results: the student has no confirmed results yet, so nothing can be checked;
 * - eligible: the student can enter it already;
 * - found: steps and similar programmes (either list may be empty).
 */
export type PathwaysAnswer = { state: 'unavailable' } | { state: 'no_results' } | { state: 'eligible' } | ({ state: 'found' } & Pathways);

@Injectable()
export class FindPathways implements UseCase<{ caller: Caller; programId: string }, PathwaysAnswer> {
  private readonly engine = new EligibilityEngine();

  constructor(
    private readonly profile: ProfileGateway,
    private readonly catalogue: CatalogueGateway,
  ) {}

  async execute({ caller, programId }: { caller: Caller; programId: string }): Promise<PathwaysAnswer> {
    const studentId = await this.profile.studentIdFor(caller);
    const [snapshot, target] = await Promise.all([this.profile.snapshot(studentId), this.catalogue.programme(programId)]);
    if (!target) return { state: 'unavailable' };
    if (snapshot.grades.length === 0 && snapshot.cgpa === null) return { state: 'no_results' };

    // Only the levels a step or a similar programme can be at, and only programmes in a related field.
    const levels = [...new Set<StudyLevel>([target.studyLevel, ...stepLevels(target, snapshot)])];
    const candidates = (await this.catalogue.programmesAt(levels)).filter((p) => p.id !== target.id && closeness(target, p) !== null);
    const [requirements, subjectNames, necField] = await Promise.all([
      this.catalogue.publishedRequirements([target.id, ...candidates.map((p) => p.id)]),
      this.catalogue.subjectNames(),
      this.catalogue.necFields(),
    ]);
    const ctx = { snapshot, subjectNames, necField };

    const own = bestOf(requirementsFor(requirements.filter((r) => r.programId === target.id), snapshot), (r) => this.engine.check(r, ctx));
    if (own?.result.status === 'eligible') return { state: 'eligible' };
    return { state: 'found', ...findPathways({ target, candidates, requirements, snapshot, ctx, targetEligible: false }, this.engine) };
  }
}
