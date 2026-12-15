import { describe, expect, it } from 'vitest';
import type { AdminTask } from './api';
import { bulkTasks, groupHref, groupTasks } from './task-groups';

const task = (over: Partial<AdminTask>): AdminTask => ({
  kind: 'requirement', id: 'r1', programmeId: 'p1', institutionId: 'i1', programmeName: 'Diploma A', institutionName: 'UTeM', entryRoute: 'spm', versionNo: 1,
  status: 'draft', preparedBy: 'me', returnReason: null, updatedAt: new Date('2026-12-02'), isChange: false, ...over,
});

describe('groupTasks', () => {
  it('puts a programme and its requirements on one row, in the order they came', () => {
    const groups = groupTasks([task({}), task({ id: 'x', programmeId: 'p2', programmeName: 'B' }), task({ kind: 'programme', id: 'p1', updatedAt: new Date('2026-12-01') }), task({ id: 'r2', entryRoute: 'stpm' })]);
    expect(groups.map((g) => [g.name, g.kind, g.requirements.length])).toEqual([['Diploma A', 'programme', 2], ['B', 'requirements', 1]]);
    expect(groups[0]!.since).toEqual(new Date('2026-12-01'));
  });
  it('keeps the reason something was sent back', () => {
    expect(groupTasks([task({ status: 'returned', returnReason: 'Semak gred' }), task({ kind: 'programme', id: 'p1' })])[0]!.returnReason).toBe('Semak gred');
  });
  it('keeps an institution delete on its own row, outside bulk actions', () => {
    const [g] = groupTasks([task({ kind: 'institution', id: 'i1', programmeId: null })]);
    expect(g!.kind).toBe('institution');
    expect(bulkTasks(g!)).toEqual([]);
    expect(groupHref(g!, 'ms')).toBe('/ms/admin/institusi/i1?tab=tetapan');
  });
});

describe('bulkTasks and groupHref', () => {
  it('sends the programme alone when it is there, else every requirement', () => {
    expect(bulkTasks(groupTasks([task({}), task({ kind: 'programme', id: 'p1' })])[0]!).map((t) => t.kind)).toEqual(['programme']);
    expect(bulkTasks(groupTasks([task({}), task({ id: 'r2' })])[0]!).map((t) => t.id)).toEqual(['r1', 'r2']);
  });
  it('opens a lone requirement directly, several on the programme', () => {
    expect(groupHref(groupTasks([task({})])[0]!, 'ms')).toBe('/ms/admin/syarat/r1');
    expect(groupHref(groupTasks([task({}), task({ id: 'r2' })])[0]!, 'ms')).toBe('/ms/admin/program/p1?tab=syarat');
  });
});
