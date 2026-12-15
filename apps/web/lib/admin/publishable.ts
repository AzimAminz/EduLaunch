import type { ProgrammeRow, SpecialRequirement } from './api';

/**
 * Whether a programme is ready for students, decided by the system so that an admin can publish many at once: one
 * that lacks something, or whose Syarat Khas has not come in yet, stays a draft and says why.
 */
export type HoldReason = ProgrammeRow['missing'][number] | 'special_reading' | 'special_failed';

type Row = Pick<ProgrammeRow, 'status' | 'pendingStatus' | 'openDrafts' | 'missing' | 'programCode'>;

/** There is something students do not see yet: the programme itself, a change to it, or a requirement draft. */
export const hasUnpublished = (row: Pick<Row, 'status' | 'pendingStatus' | 'openDrafts'>) => row.status === 'draft' || (row.status === 'published' && (row.pendingStatus !== null || row.openDrafts > 0));

export function holdReasons(row: Row, special: ReadonlyArray<Pick<SpecialRequirement, 'code' | 'status'>>): HoldReason[] {
  const mine = row.programCode ? special.filter((s) => s.code === row.programCode) : [];
  return [
    ...row.missing,
    // Publishing without Syarat Khas would check students against part of the requirement only.
    ...(mine.some((s) => s.status === 'pending') ? (['special_reading'] as const) : []),
    ...(mine.some((s) => s.status === 'failed') ? (['special_failed'] as const) : []),
  ];
}
