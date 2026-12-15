import { describe, expect, it } from 'vitest';
import { awaitsChoice } from './careers';

const draft = (status: 'pending' | 'approved' | 'rejected') => ({ occupationCode: '2511-04', title: 'x', titleEn: null, unitTitle: 'y', score: 0.8, status, decidedAt: null });

describe('awaitsChoice', () => {
  it('is true only while nothing of the field has been decided', () => {
    expect(awaitsChoice({ isGap: true, drafts: [draft('pending'), draft('pending')] })).toBe(true);
    expect(awaitsChoice({ isGap: true, drafts: [draft('approved'), draft('pending')] })).toBe(false);
    expect(awaitsChoice({ isGap: true, drafts: [draft('rejected')] })).toBe(false);
    expect(awaitsChoice({ isGap: true, drafts: [] })).toBe(false);
    expect(awaitsChoice({ isGap: false, drafts: [draft('pending')] })).toBe(false);
  });
});
