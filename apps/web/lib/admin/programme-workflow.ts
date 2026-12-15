/**
 * What can be done with a programme right now, worked out from its status and whether it has an unpublished change.
 * One step: an admin checks it and publishes it. The catalogue service checks the same rules again.
 */
export type WorkflowAction = 'publish' | 'edit' | 'discard' | 'archive' | 'reopen' | 'delete' | 'unpublish';
export type WorkflowMessage = 'draft' | 'published' | 'change' | 'archived';

export interface Workflow {
  message: WorkflowMessage;
  /** In this order; the first is the main one. */
  actions: WorkflowAction[];
  /** Whether the edit page opens now. */
  canEdit: boolean;
}

export function programmeWorkflow(p: { status: 'draft' | 'published' | 'archived'; pendingStatus: 'draft' | null }): Workflow {
  if (p.status === 'draft') return { message: 'draft', actions: ['publish', 'edit', 'delete'], canEdit: true };
  if (p.status === 'archived') return { message: 'archived', actions: ['reopen', 'delete'], canEdit: false };
  // Students keep seeing the published version until the change is published too.
  if (p.pendingStatus) return { message: 'change', actions: ['publish', 'edit', 'discard'], canEdit: true };
  return { message: 'published', actions: ['edit', 'unpublish', 'archive'], canEdit: true };
}

export interface FieldChange {
  field: string;
  before: string;
  after: string;
}

/**
 * The fields a pending change alters, as text for a before / after table. `show` turns each field's value into words
 * (names instead of IDs, "Ya" for true); unchanged fields are left out.
 */
export function changedFields<T extends Record<string, unknown>>(live: T, proposed: T, show: Partial<Record<keyof T, (value: T[keyof T]) => string>>): FieldChange[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(Array.isArray(a) ? [...a].sort() : a) === JSON.stringify(Array.isArray(b) ? [...b].sort() : b);
  return (Object.keys(show) as Array<keyof T>)
    .filter((key) => !same(live[key], proposed[key]))
    .map((key) => ({ field: String(key), before: show[key]!(live[key]), after: show[key]!(proposed[key]) }));
}
