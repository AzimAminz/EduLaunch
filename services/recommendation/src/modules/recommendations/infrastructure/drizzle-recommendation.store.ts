import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE, type Database } from '@edulaunch/nest-kit';
import { asc, desc, eq, min, ne, sql } from 'drizzle-orm';
import * as schema from '../../../infrastructure/db/schema.js';
import { RecommendationStore } from '../application/ports.js';
import type { StudentOutlook } from '../domain/outlook.js';
import { SCORING_VERSION, STALE_VERSION, type RecommendationItem } from '../domain/recommendation-list.js';

const { recommendations, studentOutlooks } = schema;

@Injectable()
export class DrizzleRecommendationStore extends RecommendationStore {
  constructor(@Inject(DRIZZLE) private readonly db: Database<typeof schema>) {
    super();
  }

  async replaceFor(studentId: string, items: RecommendationItem[], outlook: StudentOutlook): Promise<void> {
    await this.db.transaction(async (tx) => {
      // Two pages opened together can both work the list out: the second waits, then replaces the first's.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${studentId}, 0))`);
      // A list from before outlooks were kept still tells when the student first had one.
      const [before] = await tx.select({ at: min(recommendations.generatedAt) }).from(recommendations).where(eq(recommendations.studentId, studentId));
      const kept = { outlook, generatedAt: new Date(), scoringVersion: SCORING_VERSION };
      await tx
        .insert(studentOutlooks)
        .values({ studentId, ...kept, firstGeneratedAt: before?.at ?? kept.generatedAt })
        .onConflictDoUpdate({ target: studentOutlooks.studentId, set: kept });
      await tx.delete(recommendations).where(eq(recommendations.studentId, studentId));
      if (items.length) {
        await tx.insert(recommendations).values(items.map((i) => ({ ...i, studentId, scoringVersion: SCORING_VERSION, offerMargin: i.offerMargin === null ? null : String(i.offerMargin) })));
      }
    });
  }

  async listFor(studentId: string): Promise<RecommendationItem[]> {
    const rows = await this.db.select().from(recommendations).where(eq(recommendations.studentId, studentId)).orderBy(desc(recommendations.isTopMatch), asc(recommendations.eligibility), desc(recommendations.score));
    return rows.map(({ studentId: _s, generatedAt: _g, scoringVersion: _v, offerMargin, ...r }) => ({ ...r, offerMargin: offerMargin === null ? null : Number(offerMargin) }));
  }

  async status(studentId: string): Promise<{ generatedAt: Date; scoringVersion: number } | null> {
    const [row] = await this.db.select({ generatedAt: recommendations.generatedAt, scoringVersion: recommendations.scoringVersion }).from(recommendations).where(eq(recommendations.studentId, studentId)).limit(1);
    return row ?? null;
  }

  async markAllStale(): Promise<void> {
    await this.db.update(recommendations).set({ scoringVersion: STALE_VERSION }).where(ne(recommendations.scoringVersion, STALE_VERSION));
    await this.db.update(studentOutlooks).set({ scoringVersion: STALE_VERSION }).where(ne(studentOutlooks.scoringVersion, STALE_VERSION));
  }

  async forget(studentId: string): Promise<void> {
    await this.db.delete(recommendations).where(eq(recommendations.studentId, studentId));
    await this.db.delete(studentOutlooks).where(eq(studentOutlooks.studentId, studentId));
  }
}
