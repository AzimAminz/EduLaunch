import 'server-only';
import { listProgrammes, listSpecialRequirements, type ProgrammeQuery, type ProgrammeRow } from './api';
import { hasUnpublished, holdReasons, type HoldReason } from './publishable';

/** What a list that can publish needs besides its rows: which rows are not ready and why, and how many wait in all. */
export async function publishList(token: string, rows: ProgrammeRow[], filters: Pick<ProgrammeQuery, 'query' | 'institutionId' | 'status' | 'level' | 'campus' | 'faculty' | 'requirements'>) {
  const waiting = rows.filter(hasUnpublished);
  const codes = waiting.flatMap((r) => (r.programCode ? [r.programCode] : []));
  // The totals count each kind (drafts, changes) on its own, so the status filter is left out here.
  const rest = { ...filters, status: undefined };
  const total = (q: ProgrammeQuery) => listProgrammes(token, { ...rest, ...q, page: 1, pageSize: 1 }).then((r) => r.total);
  const [special, drafts, changes] = await Promise.all([
    // Without the content service the rows are still shown; publishing checks again.
    listSpecialRequirements(token, codes).catch(() => []),
    !filters.status || filters.status === 'draft' ? total({ status: 'draft' }) : 0,
    !filters.status || filters.status === 'published' ? total({ withChanges: true }) : 0,
  ]);
  const holds: Record<string, HoldReason[]> = Object.fromEntries(waiting.map((r) => [r.id, holdReasons(r, special)]));
  return { holds, total: drafts + changes, page: waiting.filter((r) => holds[r.id]!.length === 0).map((r) => r.id) };
}
