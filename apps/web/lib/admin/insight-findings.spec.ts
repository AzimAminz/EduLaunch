import { describe, expect, it } from 'vitest';
import { leader, shortest } from './insight-findings';

const top = (...values: Array<number | null>) => leader(values, (v) => v);

describe('insight findings', () => {
  it('names a leader only when one stands out', () => {
    expect(top(10, 40, 20)).toBe(40);
    expect([top(40, 40, 20), top(0, 0), top(null, null), top()]).toEqual([null, null, null, null]);
    expect(top(12, null)).toBe(12);
  });

  it('finds the field with more interest than programmes, and none when they go together', () => {
    const f = (id: string, interested: number | null, programmes: number) => ({ id, interested, programmes });
    expect(shortest([f('health', 60, 10), f('eng', 40, 90)])?.id).toBe('health');
    expect(shortest([f('health', 50, 100), f('eng', 50, 98)])).toBeNull();
    expect(shortest([f('health', null, 10), f('eng', null, 90)])).toBeNull();
  });
});
