import type { Qualification } from './types';
import { tierOf, type CareerTier, type RouteView, type StepView } from './view';

/** What the student has answered so far. The map is drawn only once nothing is left to ask. */
export interface Answers {
  /** The first qualification they want to take. */
  route: Qualification | null;
  /** Where they stop studying to work, or the last step once they chose to go on. */
  end: Qualification | null;
  /** Points on the route where work was possible and they chose to keep studying. */
  passed: number;
  /** They picked a career for that work, or said they are not sure yet. */
  asked: boolean;
}
export const NOTHING: Answers = { route: null, end: null, passed: 0, asked: false };

export type Question =
  | { kind: 'route' }
  /** Work after this step, or go on to the next one? */
  | { kind: 'after'; step: StepView; next: StepView }
  | { kind: 'career'; step: StepView }
  | { kind: 'map'; route: RouteView; steps: StepView[] };

/** Steps from the student's choice on where work is possible and study can also go on (a diploma before a degree). */
const forks = (route: RouteView) => route.steps.filter((s, i) => i >= route.steps.findIndex((x) => x.qualification === route.key) && i < route.steps.length - 1 && s.work);

/** The next thing to ask, or the map. `hasCareers`: whether the field lists careers for a tier; without any, none are asked for. */
export function nextQuestion(routes: RouteView[], a: Answers, hasCareers: (tier: CareerTier) => boolean): Question {
  // With a single way on there is nothing to choose.
  const route = routes.find((r) => r.key === a.route) ?? (routes.length === 1 ? routes[0]! : null);
  if (!route) return { kind: 'route' };
  const fork = forks(route)[a.passed];
  if (!a.end && fork) return { kind: 'after', step: fork, next: route.steps[route.steps.indexOf(fork) + 1]! };
  // A path can stop only where work is possible; a foundation always goes on.
  const at = route.steps.findIndex((s) => s.qualification === a.end && s.work);
  const steps = at < 0 ? route.steps : route.steps.slice(0, at + 1);
  const last = steps[steps.length - 1]!;
  if (!a.asked && last.qualification !== 'degree' && last.tier && hasCareers(last.tier)) return { kind: 'career', step: last };
  return { kind: 'map', route, steps };
}

/** The answers before the last one; null when the student is at the first question. */
export function stepBack(routes: RouteView[], a: Answers, at: Question['kind']): Answers | null {
  const route = routes.find((r) => r.key === a.route) ?? (routes.length === 1 ? routes[0]! : null);
  if (at === 'route' || !route) return null;
  if (at === 'career' && forks(route).length) return a.end ? { ...a, end: null } : { ...a, passed: a.passed - 1 };
  if (at === 'after' && a.passed > 0) return { ...a, passed: a.passed - 1 };
  return routes.length > 1 ? NOTHING : null;
}

/** Whether anything besides the field is asked, so there is an answer to change. */
export const asks = (routes: RouteView[]) => routes.length > 1 || routes.some((r) => forks(r).length > 0);

/** Careers that fit where the path ends: a degree also leads to work that needs experience or further study. */
export const tiersOf = (end: Qualification): CareerTier[] => (end === 'degree' ? ['degree', 'senior'] : [tierOf(end) ?? 'skills']);
