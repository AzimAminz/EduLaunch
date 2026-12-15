import { describe, expect, it } from 'vitest';
import { changedFields, programmeWorkflow } from './programme-workflow';

describe('programmeWorkflow', () => {
  it('publishes a draft in one step', () => {
    expect(programmeWorkflow({ status: 'draft', pendingStatus: null })).toEqual({ message: 'draft', actions: ['publish', 'edit', 'delete'], canEdit: true });
  });
  it('publishes or throws away a change to a published programme', () => {
    expect(programmeWorkflow({ status: 'published', pendingStatus: 'draft' })).toEqual({ message: 'change', actions: ['publish', 'edit', 'discard'], canEdit: true });
  });
  it('lets a published programme be edited or taken off', () => {
    expect(programmeWorkflow({ status: 'published', pendingStatus: null }).actions).toEqual(['edit', 'unpublish', 'archive']);
  });
  it('opens an archived programme again before anything else', () => {
    expect(programmeWorkflow({ status: 'archived', pendingStatus: null })).toEqual({ message: 'archived', actions: ['reopen', 'delete'], canEdit: false });
  });
});

describe('changedFields', () => {
  it('lists only the changed fields, in words, ignoring the order of lists', () => {
    const live = { name: 'Diploma A', durationSemesters: 6, fieldIds: ['x', 'y'], hasInterview: false };
    const proposed = { name: 'Diploma B', durationSemesters: 6, fieldIds: ['y', 'x'], hasInterview: true };
    expect(
      changedFields(live, proposed, {
        name: (v) => String(v),
        durationSemesters: (v) => `${v} semester`,
        fieldIds: (v) => (v as string[]).join(', '),
        hasInterview: (v) => (v ? 'Ya' : 'Tidak'),
      }),
    ).toEqual([
      { field: 'name', before: 'Diploma A', after: 'Diploma B' },
      { field: 'hasInterview', before: 'Tidak', after: 'Ya' },
    ]);
  });
});
