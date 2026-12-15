import { describe, expect, it } from 'vitest';
import { hasUnpublished, holdReasons } from './publishable';

const row = { status: 'draft' as const, pendingStatus: null, openDrafts: 2, missing: [], programCode: 'UM6010001' };

describe('what can be published', () => {
  it('is anything students do not see yet', () => {
    expect(hasUnpublished(row)).toBe(true);
    expect(hasUnpublished({ status: 'published', pendingStatus: null, openDrafts: 0 })).toBe(false);
    expect(hasUnpublished({ status: 'published', pendingStatus: 'draft', openDrafts: 0 })).toBe(true);
    expect(hasUnpublished({ status: 'published', pendingStatus: null, openDrafts: 1 })).toBe(true);
    expect(hasUnpublished({ status: 'archived', pendingStatus: null, openDrafts: 3 })).toBe(false);
  });
});

describe('holdReasons', () => {
  it('lets a complete programme through', () => {
    expect(holdReasons(row, [{ code: 'UM6010001', status: 'done' }])).toEqual([]);
    expect(holdReasons({ ...row, programCode: null }, [])).toEqual([]);
  });
  it('holds back what is missing, and Syarat Khas that is not in yet', () => {
    expect(holdReasons({ ...row, missing: ['nec'] }, [{ code: 'UM6010001', status: 'pending' }])).toEqual(['nec', 'special_reading']);
    expect(holdReasons(row, [{ code: 'UM6010001', status: 'failed' }, { code: 'UM6010001', status: 'done' }])).toEqual(['special_failed']);
  });
  it('ignores the readings of other programmes', () => {
    expect(holdReasons(row, [{ code: 'UM6010002', status: 'pending' }])).toEqual([]);
  });
});
