import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { EventBus } from '@edulaunch/nest-kit';
import { Events, type EventPayloads } from '@edulaunch/contracts';
import { GenerateRecommendations } from './generate-recommendations.use-case.js';
import { RoadmapCatalogue } from '../../roadmap/application/get-roadmap.use-case.js';
import { RecommendationStore } from './ports.js';

/**
 * Keeps cached recommendations fresh. A student's results or interests changed: their list is worked out at once.
 * The catalogue changed: any student may gain or lose a programme (one that was not on their list too), so every list
 * is marked out of date and worked out again when its student next opens it, however many programmes are published.
 */
@Injectable()
export class RecomputeOnChange implements OnApplicationBootstrap {
  constructor(
    @Inject(EventBus) private readonly events: EventBus,
    private readonly generate: GenerateRecommendations,
    private readonly store: RecommendationStore,
    private readonly roadmap: RoadmapCatalogue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.events.subscribe('student-changed', [Events.AcademicRecordConfirmed, Events.AssessmentCompleted, Events.ActivityCompleted], async (e) => {
      const { studentId } = e.payload as EventPayloads[typeof Events.AcademicRecordConfirmed];
      await this.generate.execute({ studentId });
    });

    // The queue keeps its first name, so no old queue is left collecting messages.
    await this.events.subscribe('requirement-published', [Events.RequirementPublished, Events.ProgrammeChanged, Events.ProgrammeDeleted, Events.InstitutionDeleted], () => {
      this.roadmap.clear();
      return this.store.markAllStale();
    });

    // A deleted account takes its cached recommendations with it.
    await this.events.subscribe('account-deleted', [Events.AccountDeleted], async (e) => {
      const { studentId } = e.payload as EventPayloads[typeof Events.AccountDeleted];
      await this.store.forget(studentId);
    });
  }
}
