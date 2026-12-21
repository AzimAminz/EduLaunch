import { describe, expect, it } from 'vitest';
import { fixHref, gapsByInstitution, toFixCount } from './data-gaps';

const items = [
  { id: 'a', institutionId: 'um', gaps: ['no_merit' as const] },
  { id: 'b', institutionId: 'um', gaps: ['nec_no_careers' as const, 'no_merit' as const] },
  { id: 'c', institutionId: 'usm', gaps: ['no_requirement' as const] },
];

describe('data gaps', () => {
  it('groups programmes with something to fix by institution, leaving merit-only ones out', () => {
    const by = gapsByInstitution(items);
    expect(by.get('um')?.map((i) => i.id)).toEqual(['b']);
    expect(by.get('usm')?.map((i) => i.id)).toEqual(['c']);
    expect(toFixCount(items)).toBe(2);
  });

  it('sends each gap to the page that fills it, and merit nowhere', () => {
    expect(fixHref('no_requirement', 'p', '/ms/admin')).toBe('/ms/admin/program/p/tambah-syarat');
    expect(fixHref('no_nec', 'p', '/ms/admin')).toBe('/ms/admin/program/p/sunting');
    expect(fixHref('no_merit', 'p', '/ms/admin')).toBeNull();
  });
});
