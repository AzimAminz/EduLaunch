import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE, type Database } from '@edulaunch/nest-kit';
import * as schema from '../../../infrastructure/db/schema.js';
import { SCORING_VERSION } from '../../recommendations/domain/recommendation-list.js';
import { InsightStore } from '../application/ports.js';

const { studentOutlooks } = schema;

@Injectable()
export class DrizzleInsightStore extends InsightStore {
  constructor(@Inject(DRIZZLE) private readonly db: Database<typeof schema>) {
    super();
  }

  async outlooks() {
    const rows = await this.db.select({ studentId: studentOutlooks.studentId, outlook: studentOutlooks.outlook, version: studentOutlooks.scoringVersion }).from(studentOutlooks);
    // Summaries kept before version 10 have no blockers; the rest of them still holds.
    return new Map(rows.map((o) => [o.studentId, { outlook: { ...o.outlook, missed: o.outlook.missed ?? 0, blockers: o.outlook.blockers ?? [] }, isFresh: o.version === SCORING_VERSION }]));
  }
}
