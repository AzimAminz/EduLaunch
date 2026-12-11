import { describe, expect, it } from 'vitest';
import { newestVersion, rereadDecision } from './reread';

const at = (s: number) => new Date(Date.UTC(2026, 11, 1, 0, 0, s));

describe('rereadDecision', () => {
  it('leaves a slot alone when the newest version already reads the same', () => {
    expect(rereadDecision({ latest: { status: 'published', updatedAt: at(0) }, same: true, special: 'done' })).toEqual({ kind: 'same' });
  });

  it('makes a new draft version over a published requirement that reads differently', () => {
    expect(rereadDecision({ latest: { status: 'published', updatedAt: at(0) }, same: false, special: 'done' })).toEqual({ kind: 'new_version' });
    expect(rereadDecision({ latest: { status: 'published', updatedAt: at(0) }, same: false, special: null })).toEqual({ kind: 'new_version' });
  });

  it('refills a draft nobody edited, and never one a person edited or one in review', () => {
    expect(rereadDecision({ latest: { status: 'draft', createdAt: at(0), updatedAt: at(7) }, same: false, special: 'done' })).toEqual({ kind: 'refill' });
    expect(rereadDecision({ latest: { status: 'draft', createdAt: at(0), updatedAt: at(600) }, same: false, special: 'done' })).toEqual({ kind: 'skip', reason: 'edited' });
    expect(rereadDecision({ latest: { status: 'draft', updatedAt: at(7) }, same: false, special: 'done' })).toEqual({ kind: 'skip', reason: 'edited' });
    expect(rereadDecision({ latest: { status: 'returned', createdAt: at(0), updatedAt: at(1) }, same: false, special: 'done' })).toEqual({ kind: 'skip', reason: 'edited' });
    expect(rereadDecision({ latest: { status: 'in_review', updatedAt: at(0) }, same: false, special: 'done' })).toEqual({ kind: 'skip', reason: 'in_review' });
  });

  it('waits while Syarat Khas is still being read or failed, so it is not dropped', () => {
    expect(rereadDecision({ latest: { status: 'published', updatedAt: at(0) }, same: false, special: 'pending' })).toEqual({ kind: 'skip', reason: 'special_not_read' });
    expect(rereadDecision({ latest: { status: 'published', updatedAt: at(0) }, same: false, special: 'failed' })).toEqual({ kind: 'skip', reason: 'special_not_read' });
  });
});

describe('newestVersion', () => {
  it('takes the highest version that is not archived', () => {
    expect(newestVersion([{ versionNo: 1, status: 'published' as const }, { versionNo: 3, status: 'archived' as const }, { versionNo: 2, status: 'draft' as const }])?.versionNo).toBe(2);
    expect(newestVersion([])).toBeNull();
  });
});
