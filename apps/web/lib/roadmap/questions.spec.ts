import { describe, expect, it } from 'vitest';
import { NOTHING, asks, beforeOf, nextQuestion, pickOf, repick, tiersOf, type Answers } from './questions';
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
/** Without lists of programmes unless a test names the steps that have one. */
const ask = (a: Partial<Answers>, list = routes, careers = true, listed: Qualification[] = []) => nextQuestion(list, { ...NOTHING, ...a }, () => careers, (q) => listed.includes(q));
const path = (q: ReturnType<typeof ask>) => (q.kind === 'map' ? q.steps.map((s) => s.qualification) : q.kind);

describe('nextQuestion', () => {
  it('asks what to take first, unless there is one way only', () => {
    expect(ask({}).kind).toBe('route');
    expect(path(ask({ asked: true }, [foundation]))).toEqual(['foundation', 'degree']);
  });

  it('a foundation has no work question: it leads to a degree and nothing else, whose work is asked last', () => {
    expect(ask({ route: 'foundation' })).toMatchObject({ kind: 'career', step: { qualification: 'degree' } });
    expect(path(ask({ route: 'foundation', end: 'foundation', asked: true }))).toEqual(['foundation', 'degree']);
  });

  it('a diploma asks work or study; both ask for the work at the end', () => {
    expect(ask({ route: 'diploma' })).toMatchObject({ kind: 'after', step: { qualification: 'diploma' }, next: { qualification: 'degree' } });
    expect(ask({ route: 'diploma', end: 'diploma' }).kind).toBe('career');
    expect(path(ask({ route: 'diploma', end: 'diploma', asked: true }))).toEqual(['diploma']);
    expect(ask({ route: 'diploma', passed: 1 })).toMatchObject({ kind: 'career', step: { qualification: 'degree' } });
    expect(path(ask({ route: 'diploma', passed: 1, asked: true }))).toEqual(['diploma', 'degree']);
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

describe('programmes', () => {
  const LISTS: Qualification[] = ['foundation', 'diploma', 'degree', 'vocational_college', 'svm', 'dvm'];
  const at = (a: Partial<Answers>, list = routes) => ask(a, list, true, LISTS);

  it('asks field by field: programme, work or study, the programme that follows on, then the work', () => {
    const D = 'Diploma Elektrik';
    expect(at({ route: 'diploma' })).toMatchObject({ kind: 'programme', step: { qualification: 'diploma' }, before: null });
    expect(at({ route: 'diploma', picks: { diploma: D } }).kind).toBe('after');
    expect(at({ route: 'diploma', picks: { diploma: D }, end: 'diploma' }).kind).toBe('career');
    expect(at({ route: 'diploma', picks: { diploma: D }, passed: 1 })).toMatchObject({ kind: 'programme', step: { qualification: 'degree' }, before: { qualification: 'diploma', pick: D } });
    expect(at({ route: 'diploma', picks: { diploma: D, degree: null }, passed: 1 })).toMatchObject({ kind: 'career', step: { qualification: 'degree' } });
    expect(path(at({ route: 'diploma', picks: { diploma: D, degree: null }, passed: 1, asked: true }))).toEqual(['diploma', 'degree']);
  });

  it('asks nothing again of a path saved before programmes could be chosen', () => {
    expect(path(at({ route: 'diploma', end: 'degree', asked: true }))).toEqual(['diploma', 'degree']);
  });

  it('asks for a Kolej Vokasional course once: it runs on to the DVM', () => {
    const kv = route('vocational_college', 'vocational_college', 'svm', 'dvm', 'degree');
    const picks = { vocational_college: 'Teknologi Elektrik' };
    expect(pickOf(picks, 'dvm')).toBe('Teknologi Elektrik');
    expect(at({ route: 'vocational_college', picks }, [foundation, kv])).toMatchObject({ kind: 'after', step: { qualification: 'svm' } });
    expect(beforeOf(kv, 'degree', picks, (q) => LISTS.includes(q))).toMatchObject({ qualification: 'dvm', pick: 'Teknologi Elektrik' });
  });

  it('leaves later programmes to be chosen again when an earlier one changes', () => {
    expect(repick(diploma, { diploma: 'A', degree: 'B' }, 'diploma', 'C')).toEqual({ diploma: 'C', degree: null });
    expect(repick(diploma, { diploma: 'A', degree: 'B' }, 'degree', 'C')).toEqual({ diploma: 'A', degree: 'C' });
  });
});

it('knows what can be changed and which careers fit', () => {
  const none = () => false;
  expect([asks([foundation], none), asks([diploma], none), asks(routes, none), asks([foundation], (q) => q === 'degree')]).toEqual([false, true, true, true]);
  expect([tiersOf('degree'), tiersOf('diploma'), tiersOf('skm')]).toEqual([['degree', 'senior'], ['diploma'], ['skills']]);
});
