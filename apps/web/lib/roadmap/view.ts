import type { CareersAnswer } from '../catalogue/api';
import { explainRule } from '../eligibility/explain';
import { format, type Dictionary } from '../i18n/locale';
import type { Group, Qualification, Reason, Route, Standing, Step } from './types';

export type CareerTier = 'skills' | 'diploma' | 'degree' | 'senior';
export interface Career {
  code: string;
  title: string;
  /** The Malay title, which is what a saved target holds in either language. */
  label: string;
  /** Starting pay with the qualification of this tier, when KESUMA publishes one. */
  salary: number | null;
  critical: boolean;
}

/** Specialist doctors and university teachers: work that needs further study after the first degree. */
const LATER = ['2212', '231'];

/**
 * Careers of a field by the qualification they start from. MASCO's first digit is a skill level: 2 needs a degree,
 * 3 a diploma, 4 to 8 a certificate or skills training. Managers (1) come after experience, never as a first job.
 */
export function careerTiers(answers: CareersAnswer[], lang: 'ms' | 'en'): Record<CareerTier, Career[]> {
  const tiers: Record<CareerTier, Career[]> = { skills: [], diploma: [], degree: [], senior: [] };
  const seen = new Set<string>();
  for (const g of answers.flatMap((a) => (a.match === 'none' ? [] : a.groups))) {
    if (seen.has(g.code)) continue;
    seen.add(g.code);
    const pay = (q: string) => g.salaries.find((s) => s.qualification === q)?.amount ?? null;
    const career = (salary: number | null): Career => ({ code: g.code, title: lang === 'en' && g.titleEn ? g.titleEn : g.title, label: g.title.slice(0, 120), salary, critical: g.critical });
    const digit = g.code[0]!;
    if (digit === '1' || LATER.some((c) => g.code.startsWith(c))) tiers.senior.push(career(null));
    else if (digit === '2') {
      tiers.degree.push(career(pay('Ijazah')));
      // Some professions also take diploma holders (nursing): only when KESUMA lists a diploma salary for them.
      if (pay('Diploma') !== null) tiers.diploma.push(career(pay('Diploma')));
    } else if (digit === '3') tiers.diploma.push(career(pay('Diploma')));
    else tiers.skills.push(career(null));
  }
  for (const list of Object.values(tiers)) list.sort((a, b) => Number(b.critical) - Number(a.critical) || Number(b.salary !== null) - Number(a.salary !== null));
  return tiers;
}

/** The tier a qualification opens; null for those that only lead on to further study. */
export function tierOf(q: Qualification): CareerTier | null {
  if (q === 'degree') return 'degree';
  if (q === 'diploma' || q === 'dvm' || q === 'dkm') return 'diploma';
  if (q === 'certificate' || q === 'skm' || q === 'svm') return 'skills';
  return null;
}

export type Tone = 'ok' | 'info' | 'warn' | 'idle';
export const TONES: Record<Standing, Tone> = { eligible: 'ok', almost: 'info', not_yet: 'warn', verify: 'idle', later: 'idle', no_results: 'idle' };

/** Everything a stop on the map says, already worded: the client only draws it. */
export interface StepView {
  qualification: Qualification;
  name: string;
  tone: Tone;
  /** Short status under the name; null for a stop everyone passes (Form 4–5, SPM). */
  status: string | null;
  work: boolean;
  what: string;
  duration: string | null;
  /** Why it is here and where the student stands, one sentence each. */
  position: string[];
  requirements: Array<{ met: boolean; text: string }>;
  notes: string[];
  next: string;
  tier: CareerTier | null;
  /** For matriculation and STPM: the streams the field's degrees accept, and how many of them do. */
  streams: Array<{ id: string; name: string; count: string }>;
}
export interface RouteView {
  key: Qualification;
  name: string;
  tone: Tone;
  status: string;
  steps: StepView[];
}

interface Words {
  t: Dictionary['roadmap'];
  rules: Dictionary['eligibility'];
  subjects: ReadonlyMap<string, string>;
}

const SCHOOL: readonly Qualification[] = ['upper_secondary', 'spm', 'vocational_college', 'svm'];

const sentence = (g: Group, w: Words) => g.rules.map((r) => explainRule(r, w.subjects, w.rules)).join(w.t.or);

/** Unmet conditions first, and each only once; what the student must confirm is not shown as missed. */
export function requirementsOf(groups: Group[], w: Words, limit = 8): StepView['requirements'] {
  const all = groups.filter((g) => g.rules.length && !g.rules.some((r) => r.unknown)).map((g) => ({ met: g.passed, text: sentence(g, w) }));
  const unique = [...new Map(all.map((r) => [r.text, r])).values()];
  return unique.sort((a, b) => Number(a.met) - Number(b.met)).slice(0, limit);
}

function stepView(route: Route, step: Step, w: Words, school: boolean): StepView {
  const { t } = w;
  const q = step.qualification;
  const words = t.qualifications[q];
  const passing = SCHOOL.includes(q);
  const main = q === route.key;
  const position: string[] = [];
  const notes: string[] = [];
  let requirements: StepView['requirements'] = [];

  if (step.reach?.total) {
    position.push(format(step.conditions?.generalOnly ? t.position.general : t.position.reach, { open: step.reach.eligible, total: step.reach.total, name: words.name }));
    requirements = requirementsOf(step.reach.closest, w);
  }
  // Pre-university: the degrees at the end already look at SPM, so the student sees it before choosing.
  if (main && route.spm?.total) {
    position.push(format(t.position.spm, { open: route.spm.eligible, total: route.spm.total }));
    const missed = requirementsOf(route.spm.closest, w).filter((r) => !r.met);
    requirements = [...missed, ...requirements.filter((r) => !missed.some((m) => m.text === r.text))];
  }
  if (!passing && !school && step.standing === 'verify' && !step.conditions?.generalOnly) notes.push(t.position.verify);
  if (step.standing === 'no_results') notes.push(t.position.noResults);
  const after = q === 'matriculation' || q === 'stpm' ? route.steps[route.steps.indexOf(step) + 1]?.conditions : null;
  const streams = (after?.streams ?? []).flatMap((s) => (s.stream in t.streams.names ? [{ id: s.stream, name: t.streams.names[s.stream as keyof typeof t.streams.names], count: s.count }] : []));
  const c = step.conditions;
  if (c) {
    if (!step.reach) position.push(format(t.position.accepts, { count: c.programmes }));
    if (c.generalOnly) notes.push(t.position.generalOnly);
    if (c.cgpa) notes.push(format(c.cgpa.lowest === c.cgpa.demanding ? t.position.cgpaOne : t.position.cgpa, { lowest: c.cgpa.lowest.toFixed(2), demanding: c.cgpa.demanding.toFixed(2) }));
    if (c.muet) notes.push(format(t.position.muet, { band: c.muet.lowest }));
  }
  // The first choice carries the whole route's standing: a foundation the student can enter is no way to a field whose
  // degrees their SPM does not meet. Steps still ahead need no label of their own at school, where all of them are.
  const standing = main && route.spm ? route.standing : step.standing;
  const status = passing || school || standing === 'later' ? null : t.standing[standing];
  return {
    qualification: q, name: words.name, tone: passing || school ? 'idle' : TONES[standing], status, work: step.work,
    what: words.what, duration: 'duration' in words ? words.duration : null, position, requirements, notes, next: words.next, tier: tierOf(q), streams: streams.map((s) => ({ id: s.id, name: s.name, count: format(t.streams.degrees, { count: s.count }) })),
  };
}

export function routeViews(routes: Route[], w: Words, stage: Qualification): RouteView[] {
  const school = stage === 'lower_secondary';
  return routes.map((r) => ({
    key: r.key,
    name: w.t.qualifications[r.key].name,
    tone: school ? 'idle' : TONES[r.standing],
    status: school ? w.t.standing.open : w.t.standing[r.standing],
    steps: r.steps.map((s) => stepView(r, s, w, school)),
  }));
}

/** Why a field is suggested, as short sentences. Where the student stands is shown beside them, not repeated here. */
export function reasonTexts(reasons: Reason[], w: Pick<Words, 't' | 'subjects'>, typeName: (type: string) => string): string[] {
  const { t, subjects } = w;
  return reasons.flatMap((r) => {
    switch (r.code) {
      case 'interest':
        return [format(r.level === 'high' ? t.reasons.interestHigh : t.reasons.interest, { types: r.types.slice(0, 2).map(typeName).join(t.and) })];
      case 'strengths':
        return [format(t.reasons.strengths, { subjects: r.subjects.map((s) => `${subjects.get(s.subjectId) ?? ''} (${s.grade})`).join(', ') })];
      case 'continues':
        return [format(t.reasons.continues, { name: r.name })];
      case 'improve':
        return [format(t.reasons.improve, { subjects: r.subjects.map((id) => subjects.get(id) ?? '').join(t.and) })];
      default:
        return [];
    }
  });
}

export type StudyTip = keyof Dictionary['roadmap']['targets']['tips'];
/** What kind of practice helps with a subject. */
export function tipFor(name: string): StudyTip {
  if (/matemat|math|akaun|account/i.test(name)) return 'numbers';
  if (/fizik|kimia|biologi|sains|physic|chemis|biolog|science/i.test(name)) return 'science';
  if (/bahasa|english|language|melayu|malay/i.test(name)) return 'language';
  return 'facts';
}
