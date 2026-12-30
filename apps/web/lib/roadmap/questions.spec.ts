import { describe, expect, it } from 'vitest';
import { NOTHING, asks, nextQuestion, stepBack, tiersOf, type Answers } from './questions';
import type { Qualification } from './types';
import { tierOf, type RouteView } from './view';

const WORKS: Qualification[] = ['diploma', 'certificate', 'skm', 'dkm', 'svm', 'dvm', 'degree'];
const route = (key: Qualification, ...path: Qualification[]): RouteView => ({
  key, name: key, tone: 'ok', status: '',
  steps: path.map((q) => ({ qualification: q, name: q, tone: 'ok', status: null, work: WORKS.includes(q), what: '', duration: null, position: [], requirements: [], notes: [], next: '', tier: tierOf(q), streams: [] })),
});
const foundation = route('foundation', 'foundation', 'degree');
const diploma = route('diploma', 'diploma', 'degree');
const certificate = route('certificate', 'certificate', 'diploma', 'degree');
const routes = [foundation, diploma, certificate];
const ask = (a: Partial<Answers>, list = routes, careers = true) => nextQuestion(list, { ...NOTHING, ...a }, () => careers);
const path = (q: ReturnType<typeof ask>) => (q.kind === 'map' ? q.steps.map((s) => s.qualification) : q.kind);

describe('nextQuestion', () => {
  it('asks what to take first, unless there is one way only', () => {
    expect(ask({}).kind).toBe('route');
    expect(path(ask({}, [foundation]))).toEqual(['foundation', 'degree']);
  });

  it('a foundation goes straight to the map: it leads to a degree and nothing else', () => {
    expect(path(ask({ route: 'foundation' }))).toEqual(['foundation', 'degree']);
    expect(path(ask({ route: 'foundation', end: 'foundation', asked: true }))).toEqual(['foundation', 'degree']);
  });

  it('a diploma asks work or study; work asks for a career and the map stops there', () => {
    expect(ask({ route: 'diploma' })).toMatchObject({ kind: 'after', step: { qualification: 'diploma' }, next: { qualification: 'degree' } });
    expect(ask({ route: 'diploma', end: 'diploma' }).kind).toBe('career');
    expect(path(ask({ route: 'diploma', end: 'diploma', asked: true }))).toEqual(['diploma']);
    expect(path(ask({ route: 'diploma', passed: 1 }))).toEqual(['diploma', 'degree']);
  });

  it('asks again after each step where work is possible', () => {
    expect(ask({ route: 'certificate' })).toMatchObject({ step: { qualification: 'certificate' } });
    expect(ask({ route: 'certificate', passed: 1 })).toMatchObject({ kind: 'after', step: { qualification: 'diploma' } });
    expect(path(ask({ route: 'certificate', end: 'diploma', asked: true }))).toEqual(['certificate', 'diploma']);
  });

  it('asks for no career where none is listed', () => {
    expect(path(ask({ route: 'diploma', end: 'diploma' }, routes, false))).toEqual(['diploma']);
  });

  it('school steps before the choice are no fork (SVM before DVM)', () => {
    expect(ask({ route: 'dvm' }, [foundation, route('dvm', 'vocational_college', 'svm', 'dvm', 'degree')])).toMatchObject({ kind: 'after', step: { qualification: 'dvm' } });
  });
});

it('goes back one question at a time', () => {
  const at = (a: Partial<Answers>) => ({ ...NOTHING, ...a });
  expect(stepBack(routes, at({ route: 'diploma', end: 'diploma' }), 'career')).toEqual(at({ route: 'diploma' }));
  expect(stepBack(routes, at({ route: 'certificate', passed: 1 }), 'after')).toEqual(at({ route: 'certificate' }));
  expect(stepBack(routes, at({ route: 'diploma' }), 'after')).toEqual(NOTHING);
  expect(stepBack(routes, NOTHING, 'route')).toBeNull();
});

it('knows what can be changed and which careers fit', () => {
  expect([asks([foundation]), asks([diploma]), asks(routes)]).toEqual([false, true, true]);
  expect([tiersOf('degree'), tiersOf('diploma'), tiersOf('skm')]).toEqual([['degree', 'senior'], ['diploma'], ['skills']]);
});
