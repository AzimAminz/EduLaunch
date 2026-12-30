import type { StudentFacts, StudentGroup } from '@edulaunch/contracts';
import { fitLevel } from '../../recommendations/domain/scoring.js';
import type { StudentOutlook, Tally } from '../../recommendations/domain/outlook.js';

/**
 * The admin statistics: what students across Malaysia like, what they qualify for and what stands in their way.
 * Only shares leave this file, never a student or a small group:
 * - a chart is answered from at least MIN_BASE students;
 * - a share that stands for one to four students, or that is taken from fewer than five, is null.
 */
export const MIN_BASE = 30;
export const MIN_GROUP = 5;

/** The student in one record: the profile's facts and, when recommendations were worked out, their outlook. */
export interface Subject {
  facts: StudentFacts;
  kept: { outlook: StudentOutlook; isFresh: boolean } | null;
}

/**
 * How something stands for one student. `verify`: only the general requirements (Syarat Am) are published for their
 * route, so it is never called eligible. `unknown`: no confirmed results, only targets, or nothing checked.
 */
export type Standing = 'eligible' | 'verify' | 'not_yet' | 'unknown';

export interface Filters {
  group?: StudentGroup;
  state?: string;
  from?: Date;
  /** Exclusive. */
  to?: Date;
}

export interface Programme {
  id: string;
  studyLevel: string;
  fieldIds: readonly string[];
}

/** Whole percent, or null when it would describe one to four students. */
export type Share = number | null;
export interface Section<T> {
  /** Students the answer rests on; null for one to four. */
  base: number | null;
  /** Null until there are enough students. */
  data: T | null;
}

export const share = (n: number, base: number): Share => {
  if (n === 0 && base >= MIN_GROUP) return 0;
  if (n < MIN_GROUP) return null;
  return n === base ? 100 : Math.min(99, Math.max(1, Math.round((n / base) * 100)));
};
const shown = (n: number) => (n > 0 && n < MIN_GROUP ? null : n);
const section = <T>(base: number, data: () => T | null): Section<T> => ({ base: shown(base), data: base >= MIN_BASE ? data() : null });
const count = <T>(rows: readonly T[], test: (row: T) => boolean) => rows.reduce((n, r) => n + (test(r) ? 1 : 0), 0);
const byShare = <T extends { percent: Share }>(rows: T[]) => rows.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));

/** Results that count towards eligibility: confirmed, and not worked out from target grades. */
const outlookOf = (s: Subject) => (s.facts.resultsAt && s.kept && !s.kept.outlook.isTargetBased ? s.kept.outlook : null);

export function standingIn(s: Subject, tally: Tally | undefined): Standing {
  if (!outlookOf(s) || !tally) return 'unknown';
  if (tally.eligible > tally.generalOnly) return 'eligible';
  if (tally.generalOnly > 0) return 'verify';
  return tally.almost + tally.notYet > 0 ? 'not_yet' : 'unknown';
}

const fieldIn = (s: Subject, field: string) => s.kept?.outlook.fields.find((f) => f.fieldId === field);
const isTested = (s: Subject) => !!s.facts.testAt && !!s.kept?.outlook.fields.some((f) => f.fit !== null);
const likes = (s: Subject, field: string) => {
  const fit = fieldIn(s, field)?.fit ?? null;
  return fit !== null && fitLevel(fit) === 'high';
};
/** The programmes a student chose themselves: saved, or set as the target of their roadmap. */
const chosenBy = (s: Subject) => new Set([...s.facts.saved.map((x) => x.programId), ...(s.facts.targetProgramId ? [s.facts.targetProgramId] : [])]);

const matches = (s: Subject, f: Filters) =>
  (!f.group || s.facts.group === f.group) && (!f.state || s.facts.state === f.state) && (!f.from || s.facts.registeredAt >= f.from) && (!f.to || s.facts.registeredAt < f.to);

/** Groups past SPM, where the next step is a choice between pathways. */
const PATHWAY_GROUPS: readonly StudentGroup[] = ['spm', 'spm_eq', 'stpm', 'stpm_eq'];
const TOP = 8;

export function buildInsights(all: readonly Subject[], filters: Filters, fieldIds: readonly string[], programmes: readonly Programme[], states: readonly string[]) {
  const subjects = all.filter((s) => matches(s, filters));
  const tested = subjects.filter(isTested);
  const interestIn = (rows: readonly Subject[], field: string) => share(count(rows, (s) => likes(s, field)), rows.length);

  const checked = tested.filter(outlookOf);
  const blocked = subjects.flatMap((s) => {
    const o = outlookOf(s);
    return o && o.missed > 0 ? [o] : [];
  });
  const fieldsOf = new Map(programmes.map((p) => [p.id, p.fieldIds]));
  const choosers = subjects.flatMap((s) => {
    const chosen = [...chosenBy(s)].filter((id) => fieldsOf.has(id));
    return s.facts.performance && chosen.length ? [{ isExcellent: s.facts.performance === 'excellent', chosen: new Set(chosen), fields: new Set(chosen.flatMap((id) => fieldsOf.get(id)!)) }] : [];
  });
  const excellent = choosers.filter((c) => c.isExcellent);
  const others = choosers.filter((c) => !c.isExcellent);
  const known = subjects.filter((s) => outlookOf(s) && PATHWAY_GROUPS.includes(s.facts.group));
  // Every state stays on the map, whichever one the rest of the page is about.
  const located = all.filter((s) => s.facts.state && matches(s, { ...filters, state: undefined }) && isTested(s));

  return {
    students: shown(subjects.length),
    minBase: MIN_BASE,
    interest: section(tested.length, () => byShare(fieldIds.map((id) => ({ id, percent: interestIn(tested, id) })))),
    /** Of the students who like a field and have results: can they enter one of its programmes now? */
    match: section(checked.length, () =>
      fieldIds
        .flatMap((id) => {
          const fans = checked.filter((s) => likes(s, id));
          const at = (standing: Standing) => share(count(fans, (s) => standingIn(s, fieldIn(s, id)) === standing), fans.length);
          return fans.length < MIN_GROUP ? [] : [{ id, interested: fans.length, eligible: at('eligible'), verify: at('verify'), notYet: at('not_yet'), unknown: at('unknown') }];
        })
        .sort((a, b) => b.interested - a.interested)
        .slice(0, TOP),
    ),
    /** Of the programmes a student cannot enter yet, the share each requirement stands in the way of; the mean over students. */
    blockers: section(blocked.length, () => {
      const sum = new Map<string, { total: number; students: number }>();
      for (const o of blocked)
        for (const b of o.blockers) {
          const row = sum.get(b.key) ?? { total: 0, students: 0 };
          sum.set(b.key, { total: row.total + b.programmes / o.missed, students: row.students + 1 });
        }
      return byShare(
        [...sum].flatMap(([key, r]) => {
          const percent = Math.round((r.total / blocked.length) * 100);
          return r.students < MIN_GROUP || percent < 1 ? [] : [{ key, percent }];
        }),
      ).slice(0, TOP);
    }),
    /** Null data with a base that is large enough: too few of the savers are excellent, or too few are not. */
    excellent: section(choosers.length, () => {
      const fields = fieldIds
        .map((id) => ({ id, excellent: share(count(excellent, (c) => c.fields.has(id)), excellent.length), others: share(count(others, (c) => c.fields.has(id)), others.length) }))
        .sort((a, b) => (b.excellent ?? 0) - (a.excellent ?? 0) || (b.others ?? 0) - (a.others ?? 0))
        .slice(0, TOP);
      if (others.length < MIN_GROUP || !fields.some((f) => f.excellent)) return null;
      const programmes = [...new Set(excellent.flatMap((c) => [...c.chosen]))].flatMap((id) => {
        const percent = share(count(excellent, (c) => c.chosen.has(id)), excellent.length);
        return percent === null ? [] : [{ id, percent }];
      });
      return { fields, programmes: byShare(programmes).slice(0, 5) };
    }),
    /** How much of each next step is open: the share of its programmes a student can enter, as the mean over students. */
    pathways: section(known.length, () =>
      PATHWAY_GROUPS.flatMap((group) => {
        const own = known.filter((s) => s.facts.group === group);
        if (own.length < MIN_GROUP) return [];
        const levels = [...new Set(own.flatMap((s) => outlookOf(s)!.levels.map((l) => l.studyLevel)))];
        const open = levels.flatMap((level) => {
          const tallies = own.flatMap((s) => outlookOf(s)!.levels.filter((l) => l.studyLevel === level));
          if (tallies.length < MIN_GROUP) return [];
          const mean = (part: (t: Tally) => number) => Math.round((tallies.reduce((n, t) => n + part(t) / (t.eligible + t.almost + t.notYet), 0) / tallies.length) * 100);
          return [{ level, eligible: mean((t) => t.eligible - t.generalOnly), verify: mean((t) => t.generalOnly) }];
        });
        return [{ group, base: own.length, levels: open }];
      }),
    ),
    supply: {
      base: shown(tested.length),
      programmes: programmes.length,
      fields: fieldIds.map((id) => ({ id, programmes: count(programmes, (p) => p.fieldIds.includes(id)), interested: tested.length >= MIN_BASE ? interestIn(tested, id) : null })),
    },
    states: section(located.length, () =>
      states.flatMap((state) => {
        const own = located.filter((s) => s.facts.state === state);
        return own.length < MIN_GROUP ? [] : [{ state, base: own.length, fields: fieldIds.map((id) => ({ id, percent: interestIn(own, id) })) }];
      }),
    ),
    /** Students whose recommendations are missing or out of date; those without a level have nothing to work out. */
    due: count(subjects, (s) => s.facts.group !== 'none' && !s.kept?.isFresh),
  };
}
export type Insights = ReturnType<typeof buildInsights>;
