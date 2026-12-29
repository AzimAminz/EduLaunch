import { describe, expect, it } from 'vitest';
import { EntryRoutesByLevel, type StudyLevel } from '@edulaunch/contracts';
import { routeGroups, routesForLevel } from './routes-for-level';

describe('routeGroups', () => {
  it('puts the routes of a degree together on a diploma, without Form 3', () => {
    expect(routeGroups('diploma')).toEqual({
      usual: ['spm', 'sijil', 'svm', 'skm'],
      others: [{ level: 'degree', routes: ['stpm', 'a_level', 'matrikulasi', 'diploma', 'dvm', 'dkm'] }],
    });
  });

  it('offers a Form 4 stream only Form 3', () => {
    expect(routeGroups('form4_stream')).toEqual({ usual: ['form3'], others: [] });
  });

  it('leaves no route out at any level', () => {
    for (const level of Object.keys(EntryRoutesByLevel) as StudyLevel[]) {
      const { usual, others } = routeGroups(level);
      expect([...usual, ...others.flatMap((g) => g.routes)].sort()).toEqual([...routesForLevel(level)].sort());
    }
  });
});
