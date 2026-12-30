import 'server-only';
import { listResultReleases } from '../engagement/api';
import { ReviewStatus, getAfterForm3, getCareerDrafts, getDataGaps, getUnpublished, listAdminInstitutions, listProgrammes } from './api';
import { awaitsChoice } from './careers';
import { afterForm3Reminders } from './after-form3';
import { loadEpanduanUpdates } from './epanduan-updates';

/** A figure that cannot be read is left out, so one service being down never hides the rest of the page. */
const maybe = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

/** Everything the home page shows. Only what waits to be published is required; it throws when that cannot be read. */
export async function loadOverview(token: string) {
  const recent = { sort: 'updated' as const, direction: 'desc' as const, page: 1, pageSize: 5 };
  const [unpublished, gaps, releases, institutions, drafts, changes, careers, epanduan, afterForm3, statuses] = await Promise.all([
    getUnpublished(token),
    maybe(getDataGaps(token)),
    maybe(listResultReleases(token)),
    maybe(listAdminInstitutions(token)),
    maybe(listProgrammes(token, { ...recent, status: 'draft' })),
    maybe(listProgrammes(token, { ...recent, withChanges: true })),
    maybe(getCareerDrafts(token)),
    maybe(loadEpanduanUpdates(token)),
    maybe(getAfterForm3(token)),
    maybe(Promise.all(ReviewStatus.options.map(async (status) => [status, (await listProgrammes(token, { status, page: 1, pageSize: 1 })).total] as const))),
  ]);
  return {
    unpublished,
    gaps,
    releases,
    institutions,
    epanduan,
    reminders: afterForm3Reminders(afterForm3, institutions ?? []),
    /** Fields of study with career proposals nobody has looked at yet. */
    careerFields: careers?.fields.filter(awaitsChoice).length ?? 0,
    /** What was worked on last and is not published yet, newest first. */
    recent: [...(drafts?.items ?? []), ...(changes?.items ?? [])].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, 5),
    statuses: statuses && (Object.fromEntries(statuses) as Record<ReviewStatus, number>),
  };
}
