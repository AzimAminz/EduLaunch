import { describe, expect, it } from 'vitest';
import { readiness } from './readiness';

const base = { studyLevel: 'degree', necCode: '0712', durationSemesters: 8, entryRoutes: ['stpm', 'diploma'], requirements: [{ entryRoute: 'stpm', status: 'draft' }] };

describe('readiness', () => {
  it('counts the routes that have a requirement', () => {
    expect(readiness(base)).toEqual([
      { key: 'nec', ok: true },
      { key: 'duration', ok: true },
      { key: 'requirements', ok: false, done: 1, total: 2 },
    ]);
  });
  it('is complete when every route is written', () => {
    const done = { ...base, requirements: [...base.requirements, { entryRoute: 'diploma', status: 'published' }] };
    expect(readiness(done).every((x) => x.ok)).toBe(true);
  });
  it('does not count an archived requirement, and is never complete without one', () => {
    expect(readiness({ ...base, entryRoutes: [], requirements: [{ entryRoute: 'stpm', status: 'archived' }] }).at(-1)).toEqual({ key: 'requirements', ok: false, done: 0, total: 1 });
  });
  it('asks no NEC field of a Form 4 stream', () => {
    expect(readiness({ ...base, studyLevel: 'form4_stream', necCode: null }).some((x) => x.key === 'nec')).toBe(false);
  });
});
