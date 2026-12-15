import { describe, expect, it } from 'vitest';
import { fixHref, isGapTab, rowsFor } from './data-gaps';

const items = [
  { id: 'a', gaps: ['no_merit' as const] },
  { id: 'b', gaps: ['nec_no_careers' as const, 'no_merit' as const] },
  { id: 'c', gaps: ['no_requirement' as const] },
];

describe('data gaps', () => {
  it('lists only programmes with something to fix under "semua", and merit on its own tab', () => {
    expect(rowsFor(items, 'semua').map((i) => i.id)).toEqual(['b', 'c']);
    expect(rowsFor(items, 'merit').map((i) => i.id)).toEqual(['a', 'b']);
    expect(rowsFor(items, 'nec-umum').map((i) => i.id)).toEqual(['b']);
  });

  it('sends each gap to the page that fills it, and merit nowhere', () => {
    expect(fixHref('no_requirement', 'p', '/ms/admin')).toBe('/ms/admin/program/p/tambah-syarat');
    expect(fixHref('no_nec', 'p', '/ms/admin')).toBe('/ms/admin/program/p/sunting');
    expect(fixHref('no_merit', 'p', '/ms/admin')).toBeNull();
  });

  it('knows its tabs', () => {
    expect(isGapTab('tiada-syarat')).toBe(true);
    expect(isGapTab('x')).toBe(false);
  });
});
