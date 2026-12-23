import 'server-only';
import { getProgrammeCounts, listSpecialRequirements, type ProgrammeQuery, type ProgrammeRow } from './api';
import { hasUnpublished, holdReasons, type HoldReason } from './publishable';

/** What a list that can publish needs besides its rows: which rows are not ready and why, and how many wait in all. */
export async function publishList(token: string, rows: ProgrammeRow[], filters: Pick<ProgrammeQuery, 'query' | 'institutionId' | 'status' | 'level' | 'campus' | 'state' | 'faculty' | 'requirements'>) {
  const waiting = rows.filter(hasUnpublished);
  const codes = waiting.flatMap((r) => (r.programCode ? [r.programCode] : []));
  // The totals count each kind (drafts, changes) on its own, so the status filter is left out here; one request.
  const { status, ...rest } = filters;
  const [special, counts] = await Promise.all([
    // Without the content service the rows are still shown; publishing checks again.
    listSpecialRequirements(token, codes).catch(() => []),
    getProgrammeCounts(token, rest),
  ]);
  const drafts = !status || status === 'draft' ? (counts.byStatus.draft ?? 0) : 0;
  const changes = !status || status === 'published' ? counts.withChanges : 0;
  const holds: Record<string, HoldReason[]> = Object.fromEntries(waiting.map((r) => [r.id, holdReasons(r, special)]));
  return { holds, total: drafts + changes, page: waiting.filter((r) => holds[r.id]!.length === 0).map((r) => r.id) };
}
