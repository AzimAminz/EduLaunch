import type { AdminTask, ReviewStatus } from './api';

/**
 * The review list, one row per programme instead of one per requirement: a programme with eight requirement drafts is
 * one piece of work, not nine. Order is kept (the service sends the longest waiting first), so a group stands where
 * its oldest task stood.
 */
export interface TaskGroup {
  key: string;
  kind: 'programme' | 'requirements' | 'institution';
  programmeId: string | null;
  institutionId: string | null;
  name: string;
  institutionName: string | null;
  /** The programme's own draft or change, when it is in this list. */
  programme: AdminTask | null;
  requirements: AdminTask[];
  status: ReviewStatus;
  returnReason: string | null;
  /** When the oldest of them last changed. */
  since: Date;
}

export function groupTasks(tasks: readonly AdminTask[]): TaskGroup[] {
  const groups = new Map<string, TaskGroup>();
  for (const task of tasks) {
    const key = task.kind === 'institution' ? `institution:${task.id}` : `programme:${task.programmeId ?? task.id}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        kind: task.kind === 'institution' ? 'institution' : 'requirements',
        programmeId: task.programmeId,
        institutionId: task.institutionId,
        name: task.programmeName,
        institutionName: task.institutionName,
        programme: null,
        requirements: [],
        status: task.status,
        returnReason: null,
        since: task.updatedAt,
      };
      groups.set(key, group);
    }
    if (task.kind === 'programme') {
      group.programme = task;
      group.kind = 'programme';
      group.status = task.status;
    } else if (task.kind === 'requirement') group.requirements.push(task);
    group.returnReason ??= task.status === 'returned' ? task.returnReason : null;
    if (task.updatedAt < group.since) group.since = task.updatedAt;
  }
  return [...groups.values()];
}

/**
 * What a bulk action sends for a group: the programme alone when it is there, because its requirements follow it
 * (see `withRequirements` in the actions), otherwise each requirement. An institution delete is never in a bulk.
 */
export function bulkTasks(group: TaskGroup): AdminTask[] {
  if (group.kind === 'institution') return [];
  return group.programme ? [group.programme] : group.requirements;
}

/** Where a group opens: the programme, its requirements, the one requirement there is, or the institution's settings. */
export function groupHref(group: TaskGroup, locale: string): string {
  const base = `/${locale}/admin`;
  if (group.kind === 'institution') return `${base}/institusi/${group.institutionId}?tab=tetapan`;
  if (group.programme || !group.programmeId) return `${base}/program/${group.programmeId}`;
  return group.requirements.length === 1 ? `${base}/syarat/${group.requirements[0]!.id}` : `${base}/program/${group.programmeId}?tab=syarat`;
}
