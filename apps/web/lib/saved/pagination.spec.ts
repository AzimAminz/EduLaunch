import { describe, expect, it } from 'vitest';
import { pageForViewSwitch, pageItems, savedHref, savedViewOf } from './pagination';

describe('saved pagination helpers', () => {
  it('defaults to grid view and accepts list', () => {
    expect(savedViewOf(undefined)).toBe('grid');
    expect(savedViewOf('grid')).toBe('grid');
    expect(savedViewOf('list')).toBe('list');
    expect(savedViewOf('unknown')).toBe('grid');
  });

  it('keeps the user around the same item when switching between grid (9) and list (6)', () => {
    // Grid page 2 starts at index 9 -> List page 2 (items 6..11)
    expect(pageForViewSwitch(2, 'grid', 'list', 20)).toBe(2);
    // Grid page 3 starts at index 18 -> List page 4 (items 18..19)
    expect(pageForViewSwitch(3, 'grid', 'list', 20)).toBe(4);
    // List page 2 starts at index 6 -> Grid page 1 (items 0..8)
    expect(pageForViewSwitch(2, 'list', 'grid', 20)).toBe(1);
    // List page 3 starts at index 12 -> Grid page 2 (items 9..17)
    expect(pageForViewSwitch(3, 'list', 'grid', 20)).toBe(2);
  });

  it('generates compact page numbers with ellipsis', () => {
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(1, 10)).toEqual([1, 2, 3, 4, 'ellipsis', 10]);
    expect(pageItems(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
    expect(pageItems(10, 10)).toEqual([1, 'ellipsis', 7, 8, 9, 10]);
  });

  it('builds clean URLs omitting default grid and page 1', () => {
    expect(savedHref('en', 'grid', 1)).toBe('/en/simpanan');
    expect(savedHref('en', 'grid', 2)).toBe('/en/simpanan?page=2');
    expect(savedHref('en', 'list', 1)).toBe('/en/simpanan?view=list');
    expect(savedHref('en', 'list', 3)).toBe('/en/simpanan?view=list&page=3');
  });
});
