import type { RequirementVersion } from './api';

/**
 * Reading a requirement again from ePanduan (after the reader improved): what to do with one requirement slot.
 * Nothing is published here; a new or refilled draft still needs another admin's approval.
 */
export type RereadSkip = 'in_review' | 'edited' | 'special_not_read';
export type RereadDecision = { kind: 'same' } | { kind: 'new_version' } | { kind: 'refill' } | { kind: 'skip'; reason: RereadSkip };

/** A draft saved within a minute of being made was filled from ePanduan and not edited by a person since. */
export const UNTOUCHED_MS = 60_000;

export function newestVersion<V extends Pick<RequirementVersion, 'versionNo' | 'status'>>(versions: V[]): V | null {
  return versions.filter((v) => v.status !== 'archived').reduce<V | null>((a, v) => (!a || v.versionNo > a.versionNo ? v : a), null);
}

export function rereadDecision(input: {
  latest: { status: RequirementVersion['status']; createdAt?: Date; updatedAt: Date };
  /** The newest version already says what the fresh reading says. */
  same: boolean;
  /** Syarat Khas of the slot: read, still being read or failed, or none for this category. */
  special: 'pending' | 'done' | 'failed' | null;
}): RereadDecision {
  // Reading now without Syarat Khas would drop it.
  if (input.special === 'pending' || input.special === 'failed') return { kind: 'skip', reason: 'special_not_read' };
  if (input.same) return { kind: 'same' };
  const { latest } = input;
  if (latest.status === 'in_review') return { kind: 'skip', reason: 'in_review' };
  if (latest.status === 'published') return { kind: 'new_version' };
  // A draft or returned draft: refill only one nobody edited (a person's edits are never replaced).
  const untouched = latest.status === 'draft' && !!latest.createdAt && latest.updatedAt.getTime() - latest.createdAt.getTime() < UNTOUCHED_MS;
  return untouched ? { kind: 'refill' } : { kind: 'skip', reason: 'edited' };
}
