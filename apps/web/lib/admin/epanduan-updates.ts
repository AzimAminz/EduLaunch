import 'server-only';
import { SharedEpanduanCodes } from '@edulaunch/contracts';
import { getInstitutionDetail, getSeenUpdates, latestEpanduanRun, listAdminInstitutions, listInstitutionProgrammes, listNecFields, markUpdatesSeen } from './api';
import { compareFound, updateKeys } from './epanduan-import';

export interface InstitutionUpdates {
  id: string;
  name: string;
  shortName: string | null;
  fresh: number;
  changed: number;
  missing: number;
}

async function compare(token: string, institution: { id: string; code: string }, nec: ReadonlySet<string>) {
  const [{ run }, existing] = await Promise.all([latestEpanduanRun(token, institution.code), listInstitutionProgrammes(token, institution.id)]);
  // Nothing was ever read: then nothing can be said to be missing either.
  const comparison = run?.programmes.length ? compareFound(run.programmes, existing, nec) : { rows: [], missing: [] };
  return { run, comparison };
}

const necCodes = async (token: string) => new Set((await listNecFields(token)).map((n) => n.code));

/**
 * What ePanduan's latest readings hold that the catalogue does not, and the admin has not dismissed. Codes shared by
 * many colleges are left out: which programmes are this college's is for the admin to say.
 */
export async function loadEpanduanUpdates(token: string): Promise<{ institutions: InstitutionUpdates[]; checkedAt: Date | null }> {
  const [all, seen, nec] = await Promise.all([listAdminInstitutions(token), getSeenUpdates(token), necCodes(token)]);
  const results = await Promise.all(
    all
      .filter((i) => i.epanduanCode && !SharedEpanduanCodes.includes(i.epanduanCode))
      .map(async (i) => {
        const { run, comparison } = await compare(token, { id: i.id, code: i.epanduanCode! }, nec);
        const known = new Set(seen[i.epanduanCode!] ?? []);
        const unseen = updateKeys(comparison).filter((k) => !known.has(k));
        const fresh = unseen.filter((k) => k.endsWith(':new')).length;
        const missing = unseen.filter((k) => k.endsWith(':missing')).length;
        return { at: run?.status === 'done' ? run.finishedAt : null, updates: { id: i.id, name: i.name, shortName: i.shortName, fresh, missing, changed: unseen.length - fresh - missing } };
      }),
  );
  const times = results.flatMap((r) => (r.at ? [r.at.getTime()] : []));
  return {
    institutions: results.map((r) => r.updates).filter((u) => u.fresh + u.changed + u.missing > 0),
    checkedAt: times.length ? new Date(Math.max(...times)) : null,
  };
}

/** Records everything the institution's comparison says now as seen. */
export async function markInstitutionSeen(token: string, institutionId: string): Promise<void> {
  const { epanduanCode } = await getInstitutionDetail(token, institutionId);
  if (!epanduanCode) return;
  const { comparison } = await compare(token, { id: institutionId, code: epanduanCode }, await necCodes(token));
  await markUpdatesSeen(token, epanduanCode, updateKeys(comparison));
}
