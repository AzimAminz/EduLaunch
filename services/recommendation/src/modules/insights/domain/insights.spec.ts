import { randomUUID } from 'node:crypto';
import type { StudentFacts } from '@edulaunch/contracts';
import type { RuleDetail } from '../../eligibility/domain/rules.js';
import { NOT_TAKEN, outlookOf, type StudentOutlook } from '../../recommendations/domain/outlook.js';
import { MIN_BASE, buildInsights, share, standingIn, type Filters, type Subject } from './insights.js';

const NOW = new Date('2026-12-30T04:00:00Z');
const FIELDS = ['eng', 'arts'];
const PROGRAMMES = [
  { id: 'eng-1', studyLevel: 'diploma', fieldIds: ['eng'] },
  { id: 'eng-2', studyLevel: 'diploma', fieldIds: ['eng'] },
  { id: 'arts-1', studyLevel: 'diploma', fieldIds: ['arts'] },
];
const tally = (eligible = 0, almost = 0, notYet = 0, generalOnly = 0) => ({ eligible, almost, notYet, generalOnly });

const student = (facts: Partial<StudentFacts> = {}, outlook: Partial<StudentOutlook> = {}, eng = tally(1)): Subject => ({
  facts: { studentId: randomUUID(), group: 'spm', state: null, registeredAt: NOW, performance: 'good', resultsAt: NOW, testAt: NOW, saved: [], targetProgramId: null, ...facts },
  kept: {
    isFresh: true,
    outlook: { fields: [{ fieldId: 'eng', fit: 0.95, ...eng }, { fieldId: 'arts', fit: 0.1, ...tally(1) }], levels: [{ studyLevel: 'diploma', ...eng }], missed: 0, blockers: [], isTargetBased: false, ...outlook },
  },
});
const times = (n: number, make: () => Subject) => Array.from({ length: n }, make);
const build = (all: Subject[], f: Filters = {}) => buildInsights(all, f, FIELDS, PROGRAMMES, ['Johor', 'Perlis']);
const saving = (...ids: string[]) => ids.map((programId) => ({ programId, savedAt: NOW }));

describe('small groups', () => {
  it('writes no share for one to four students, and never 0% or 100% unless it is so', () => {
    expect([share(4, 100), share(3, 4), share(0, 4)]).toEqual([null, null, null]);
    expect([share(0, 30), share(5, 2000), share(1999, 2000), share(30, 30)]).toEqual([0, 1, 99, 100]);
  });

  it('answers nothing under the minimum, and says how many there are only from five', () => {
    const few = build(times(MIN_BASE - 1, student));
    for (const key of ['interest', 'match', 'blockers', 'excellent', 'pathways', 'states'] as const) expect(few[key].data).toBeNull();
    expect(few.interest.base).toBe(MIN_BASE - 1);
    expect(few.supply.fields).toEqual([{ id: 'eng', programmes: 2, interested: null }, { id: 'arts', programmes: 1, interested: null }]);
    expect(build(times(3, student))).toMatchObject({ students: null, interest: { base: null } });
    expect(build([]).students).toBe(0);
  });

  it('leaves out the states and the pathways of a small group', () => {
    const all = [...times(30, () => student({ state: 'Johor' })), ...times(4, () => student({ state: 'Perlis', group: 'stpm' }))];
    const out = build(all);
    expect(out.states.data).toEqual([{ state: 'Johor', base: 30, fields: [{ id: 'eng', percent: 100 }, { id: 'arts', percent: 0 }] }]);
    expect(out.pathways.data?.map((g) => g.group)).toEqual(['spm']);
    // The map keeps every state when one is chosen.
    expect(build(all, { state: 'Perlis' }).states.data?.map((s) => s.state)).toEqual(['Johor']);
    expect(build(all, { state: 'Perlis' }).students).toBeNull();
  });
});

describe('standing', () => {
  it('never calls a student eligible on general requirements, targets or missing results', () => {
    expect(standingIn(student(), tally(1))).toBe('eligible');
    expect(standingIn(student(), tally(3, 0, 0, 3))).toBe('verify');
    expect(standingIn(student(), tally(3, 0, 0, 2))).toBe('eligible');
    expect(standingIn(student(), tally(0, 1, 5))).toBe('not_yet');
    expect(standingIn(student(), tally())).toBe('unknown');
    expect(standingIn(student({ resultsAt: null }), tally(1))).toBe('unknown');
    expect(standingIn(student({}, { isTargetBased: true }), tally(1))).toBe('unknown');
  });
});

describe('the answers', () => {
  it('splits those who like a field and have results into parts of the same whole', () => {
    const all = [...times(20, student), ...times(10, () => student({}, {}, tally(2, 0, 0, 2))), ...times(10, () => student({}, {}, tally(0, 0, 3))), ...times(9, () => student({ resultsAt: null }))];
    const { match, interest } = build(all);
    expect(interest).toMatchObject({ base: 49, data: [{ id: 'eng', percent: 100 }, { id: 'arts', percent: 0 }] });
    expect(match).toEqual({ base: 40, data: [{ id: 'eng', interested: 40, eligible: 50, verify: 25, notYet: 25, unknown: 0 }] });
  });

  it('weighs what stands in the way per student, however many programmes each was checked on', () => {
    const all = [
      ...times(20, () => student({}, { missed: 10, blockers: [{ key: 'maths', programmes: 5 }] })),
      ...times(20, () => student({}, { missed: 200, blockers: [{ key: 'maths', programmes: 200 }] })),
      ...times(4, () => student({}, { missed: 1, blockers: [{ key: 'rare', programmes: 1 }] })),
      ...times(10, student),
    ];
    // (20 × 50% + 20 × 100% + 4 × 0%) / 44; ten students miss nothing and are not part of the question.
    expect(build(all).blockers).toEqual({ base: 44, data: [{ key: 'maths', percent: 68 }] });
  });

  it('sets what excellent students save against the others, a programme counted once per student', () => {
    const top = () => student({ performance: 'excellent', saved: saving('eng-1', 'eng-2'), targetProgramId: 'eng-1' });
    const rest = () => student({ saved: saving('arts-1') });
    expect(build([...times(10, top), ...times(20, rest)]).excellent).toEqual({
      base: 30,
      data: { fields: [{ id: 'eng', excellent: 100, others: 0 }, { id: 'arts', excellent: 0, others: 100 }], programmes: [{ id: 'eng-1', percent: 100 }, { id: 'eng-2', percent: 100 }] },
    });
    // Enough savers, too few of them excellent: the real number is told, and no answer.
    expect(build([...times(3, top), ...times(40, rest)]).excellent).toEqual({ base: 43, data: null });
    // Five excellent savers who chose differently: no share could be written.
    const split = () => [...times(3, top), ...times(3, () => student({ performance: 'excellent', saved: saving('arts-1') })), ...times(40, rest)];
    expect(build(split()).excellent).toEqual({ base: 46, data: null });
    // A programme no longer published is not a choice we can name.
    expect(build(times(30, () => student({ saved: saving('gone') }))).excellent.base).toBe(0);
  });

  it('keeps the groups past SPM apart, takes the mean of what is open to each student, and leaves school students out', () => {
    const open = (eligible: number, notYet: number) => () => student({}, { levels: [{ studyLevel: 'diploma', ...tally(eligible, 0, notYet) }] });
    const all = [...times(10, open(1, 1)), ...times(10, open(100, 0)), ...times(20, () => student({ group: 'stpm' }, { levels: [{ studyLevel: 'degree', ...tally(4, 0, 0, 4) }] })), ...times(9, () => student({ group: 'f3' }))];
    expect(build(all).pathways).toEqual({
      base: 40,
      data: [
        { group: 'spm', base: 20, levels: [{ level: 'diploma', eligible: 75, verify: 0 }] },
        { group: 'stpm', base: 20, levels: [{ level: 'degree', eligible: 0, verify: 100 }] },
      ],
    });
  });

  it('filters by group and by the day of registration, the last day included', () => {
    const all = [...times(6, student), ...times(5, () => student({ group: 'stpm', registeredAt: new Date('2026-01-01T00:00:00Z') }))];
    expect(build(all, { group: 'stpm' }).students).toBe(5);
    expect(build(all, { from: new Date('2026-12-01T00:00:00Z') }).students).toBe(6);
    expect(build(all, { to: new Date('2026-12-01T00:00:00Z') }).students).toBe(5);
  });
});

describe('what stands in the way of one student', () => {
  const rule = (over: Partial<RuleDetail>): RuleDetail => ({ type: 'min_grade', subjectId: null, required: 'C', actual: null, passed: false, ...over });
  const checked = (programId: string, unmet: RuleDetail[][], eligibility: 'eligible' | 'almost' | 'not_yet' = 'not_yet') => ({ programId, eligibility, details: { studyLevel: 'diploma', unmet } });
  const run = (...rows: ReturnType<typeof checked>[]) =>
    outlookOf({ checked: rows, fieldsOf: (id) => (id === 'c' ? ['arts'] : ['eng', 'eng']), fields: [{ id: 'eng', riasecWeights: null }, { id: 'arts', riasecWeights: null }], riasec: null, nudges: new Map(), isTargetBased: false, isBelow: (id) => id === 'maths' });

  it('names the subject whose grade is too low, once per programme', () => {
    const out = run(
      checked('a', [[rule({ subjectId: 'maths', actual: 'E' })], [rule({ type: 'subjects_from_list', subjectIds: ['maths', 'physics'], actual: 0 })]]),
      checked('b', [[rule({ type: 'min_credits', actual: 2 })]], 'almost'),
      checked('c', [], 'eligible'),
    );
    expect(out).toMatchObject({ missed: 2, blockers: [{ key: 'maths', programmes: 1 }, { key: 'min_credits', programmes: 1 }] });
    expect(out.fields).toMatchObject([{ fieldId: 'eng', eligible: 0, almost: 1, notYet: 1 }, { fieldId: 'arts', eligible: 1 }]);
  });

  it('says a subject was not taken only when none of the alternatives was', () => {
    expect(run(checked('a', [[rule({ subjectId: 'physics' })], [rule({ type: 'subjects_from_list', subjectIds: ['physics'], actual: 0 })]])).blockers).toEqual([{ key: NOT_TAKEN, programmes: 1 }]);
    expect(run(checked('a', [[rule({ subjectId: 'physics' }), rule({ subjectId: 'maths', actual: 'E' })]])).blockers).toEqual([{ key: 'maths', programmes: 1 }]);
  });
});
