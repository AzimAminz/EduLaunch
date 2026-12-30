import type { AfterForm3Source, AfterForm3Status } from './api';

/** Which special import an institution has instead of ePanduan: Kolej Vokasional or KPM's schools; null for the others. */
export const afterForm3Source = (type: string): AfterForm3Source | null => (type === 'vocational_college' ? 'kv' : type === 'secondary_school' ? 'kpm' : null);

/** ready: read and waiting for its drafts; waiting: KPM has not opened the session; failed: the portal could not be read; due: about to be read; check: the circulars need a look. */
export type ReminderKind = 'ready' | 'waiting' | 'failed' | 'due' | 'check';
export interface AfterForm3Reminder {
  institutionId: string;
  source: AfterForm3Source;
  kind: ReminderKind;
}

/** What the home page reminds the admin of from July: only for an institution that is in the catalogue. */
export function afterForm3Reminders(status: AfterForm3Status | null, institutions: ReadonlyArray<{ id: string; type: string }>): AfterForm3Reminder[] {
  if (!status) return [];
  const { kv, kpm } = status;
  const kvKind: ReminderKind | null = kv.changes ? 'ready' : !kv.due ? null : kv.last?.status === 'failed' ? 'failed' : kv.last?.status === 'not_open' ? 'waiting' : 'due';
  const kinds: Record<AfterForm3Source, ReminderKind | null> = { kv: kvKind, kpm: kpm.due ? 'check' : null };
  return (['kv', 'kpm'] as const).flatMap((source) => {
    const kind = kinds[source];
    const institution = institutions.find((i) => afterForm3Source(i.type) === source);
    return kind && institution ? [{ institutionId: institution.id, source, kind }] : [];
  });
}
