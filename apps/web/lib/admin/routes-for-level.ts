import { EntryRoutes, EntryRoutesByLevel, type EntryRoute, type StudyLevel } from '@edulaunch/contracts';

/** The routes a programme of this level can take: Form 3 leads only to a Form 4 stream, and a stream takes only Form 3. */
export const routesForLevel = (level: string): readonly EntryRoute[] => (level === 'form4_stream' ? EntryRoutesByLevel.form4_stream : EntryRoutes.filter((r) => r !== 'form3'));

/**
 * The routes to offer when adding requirements: those usual for the programme's level, then the others grouped by the
 * level their students usually go on to (after a certificate to a diploma, after STPM to a degree).
 */
export function routeGroups(level: StudyLevel): { usual: readonly EntryRoute[]; others: Array<{ level: StudyLevel; routes: EntryRoute[] }> } {
  const usual = EntryRoutesByLevel[level];
  const rest = routesForLevel(level).filter((r) => !usual.includes(r));
  const others = (['diploma', 'degree'] as const).map((to) => ({ level: to, routes: rest.filter((r) => EntryRoutesByLevel[to].includes(r)) }));
  return { usual, others: others.filter((g) => g.routes.length) };
}
