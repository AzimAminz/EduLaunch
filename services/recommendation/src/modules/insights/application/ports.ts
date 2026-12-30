import type { ProgramSummary, StudentFacts } from '@edulaunch/contracts';
import type { Subject } from '../domain/insights.js';

export interface Named {
  id: string;
  name: string;
  nameEn: string | null;
}
export interface CatalogueSnapshot {
  programmes: ProgramSummary[];
  institutions: Array<{ id: string; name: string; shortName: string | null }>;
  fields: Named[];
  subjects: Named[];
}

/** The published catalogue and the anonymous student facts, from the services that own them. */
export abstract class InsightSources {
  abstract catalogue(): Promise<CatalogueSnapshot>;
  abstract students(): Promise<StudentFacts[]>;
}

export abstract class InsightStore {
  abstract outlooks(): Promise<Map<string, NonNullable<Subject['kept']>>>;
}
