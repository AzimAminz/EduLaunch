import 'server-only';
import { listContactMessages, listResultReleases, ticketQueue } from '../engagement/api';
import { ReviewStatus, getCareerDrafts, getDataGaps, getTasks, listAdminInstitutions, listProgrammes, listTranslations } from './api';

/** A figure that cannot be read is left out, so one service being down never hides the rest of the page. */
const maybe = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

/** What each part of "Data quality" still asks for. Null when it cannot be read. */
export async function qualityCounts(token: string): Promise<{ careers: number | null; translations: number | null }> {
  const [careers, translations] = await Promise.all([maybe(getCareerDrafts(token)), maybe(listTranslations(token, { page: 1, pageSize: 1 }))]);
  return {
    // Fields that still have no approved career but have proposals to decide.
    careers: careers && careers.fields.filter((f) => f.drafts.some((d) => d.status === 'pending')).length,
    translations: translations && translations.counts.pending + translations.counts.missing,
  };
}

/** Everything the home page shows. Only the task list is required; it throws when that cannot be read. */
export async function loadOverview(token: string) {
  const [tasks, gaps, quality, questions, contact, releases, institutions, statuses] = await Promise.all([
    getTasks(token),
    maybe(getDataGaps(token)),
    qualityCounts(token),
    maybe(ticketQueue(token)),
    maybe(listContactMessages(token)),
    maybe(listResultReleases(token)),
    maybe(listAdminInstitutions(token)),
    maybe(Promise.all(ReviewStatus.options.map(async (status) => [status, (await listProgrammes(token, { status, page: 1, pageSize: 1 })).total] as const))),
  ]);
  return { tasks, gaps, quality, questions, contact, releases, institutions, statuses: statuses && (Object.fromEntries(statuses) as Record<ReviewStatus, number>) };
}
