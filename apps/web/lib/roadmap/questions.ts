import type { Qualification } from './types';
import { tierOf, type CareerTier, type RouteView, type StepView } from './view';

/** The programme, course or stream chosen at each step, by its id; null when the student is not sure yet. */
export type Picks = Partial<Record<Qualification, string | null>>;

/** What the student has answered so far. The map is drawn only once nothing is left to ask. */
export interface Answers {
  /** The first qualification they want to take. */
  route: Qualification | null;
  picks: Picks;
  /** Where they stop studying to work. */
  end: Qualification | null;
  /** Points on the route where work was possible and they chose to keep studying. */
  passed: number;
  /** They picked a career for that work, or said they are not sure yet. Nothing is asked after it. */
  asked: boolean;
}
export const NOTHING: Answers = { route: null, picks: {}, end: null, passed: 0, asked: false };

/** What was chosen at the step before, which the next programmes should follow on from. */
export interface Before {
  qualification: Qualification;
  name: string;
  pick: string | null;
}

export type Question =
  | { kind: 'route' }
  | { kind: 'programme'; step: StepView; before: Before | null }
  /** Work after this step, or go on to the next one? */
  | { kind: 'after'; step: StepView; next: StepView }
  | { kind: 'career'; step: StepView }
  | { kind: 'map'; route: RouteView; steps: StepView[] };

/** A Kolej Vokasional course runs on from the first year to the DVM: it is chosen once. */
const ONE_COURSE: readonly Qualification[] = ['vocational_college', 'svm', 'dvm'];

export function pickOf(picks: Picks, q: Qualification): string | null | undefined {
  if (picks[q] !== undefined || !ONE_COURSE.includes(q)) return picks[q];
  const known = ONE_COURSE.find((x) => picks[x] !== undefined);
  return known && picks[known];
}

/** The steps the student chooses at: from the qualification they picked, not the school years before it. */
const chosen = (route: RouteView) => route.steps.slice(Math.max(0, route.steps.findIndex((s) => s.qualification === route.key)));

/** The last earlier step a programme can be chosen at. */
export function beforeOf(route: RouteView, q: Qualification, picks: Picks, listed: (q: Qualification) => boolean): Before | null {
  const steps = chosen(route);
  const at = steps.findIndex((s) => s.qualification === q);
  const step = steps.slice(0, Math.max(0, at)).findLast((s) => listed(s.qualification));
  return step ? { qualification: step.qualification, name: step.name, pick: pickOf(picks, step.qualification) ?? null } : null;
}

/** Changing one step's programme leaves the later ones to be chosen again: they followed on from the old one. */
export function repick(route: RouteView, picks: Picks, q: Qualification, pick: string | null): Picks {
  const steps = chosen(route).map((s) => s.qualification);
  const family = ONE_COURSE.includes(q) ? ONE_COURSE : [q];
  const first = steps.findIndex((s) => family.includes(s));
  const next: Picks = {};
  steps.forEach((s, i) => {
    if (family.includes(s)) next[s] = pick;
    else if (picks[s] !== undefined) next[s] = i > first ? null : picks[s];
  });
  return next;
}

/** The next thing to ask, or the map. `hasCareers`: whether the field lists careers for a tier; `listed`: whether there are programmes to choose at a step. */
export function nextQuestion(routes: RouteView[], a: Answers, hasCareers: (tier: CareerTier) => boolean, listed: (q: Qualification) => boolean): Question {
  // With a single way on there is nothing to choose.
  const route = routes.find((r) => r.key === a.route) ?? (routes.length === 1 ? routes[0]! : null);
  if (!route) return { kind: 'route' };
  const steps = chosen(route);
  let forks = 0;
  let last = steps[steps.length - 1]!;
  for (const [i, step] of steps.entries()) {
    if (!a.asked && listed(step.qualification) && pickOf(a.picks, step.qualification) === undefined) return { kind: 'programme', step, before: beforeOf(route, step.qualification, a.picks, listed) };
    const next = steps[i + 1];
    if (!next || !step.work) continue; // a path can stop only where work is possible; a foundation always goes on
    if (a.end === step.qualification) {
      last = step;
      break;
    }
    if (!a.end && !a.asked && forks >= a.passed) return { kind: 'after', step, next };
    forks++;
  }
  if (!a.asked && tiersOf(last.qualification).some(hasCareers)) return { kind: 'career', step: last };
  return { kind: 'map', route, steps: route.steps.slice(0, route.steps.indexOf(last) + 1) };
}

/** Whether anything besides the field is asked, so there is an answer to change. */
export const asks = (routes: RouteView[], listed: (q: Qualification) => boolean) => routes.length > 1 || routes.some((r) => chosen(r).some((s) => listed(s.qualification) || (s.work && s !== r.steps[r.steps.length - 1])));

/** Careers that fit where the path ends: a degree also leads to work that needs experience or further study. */
export const tiersOf = (end: Qualification): CareerTier[] => (end === 'degree' ? ['degree', 'senior'] : [tierOf(end) ?? 'skills']);
