/**
 * The roadmap as a tree: where the student is now, the routes open to them, programmes on each route, and careers
 * each programme leads to. Nodes carry short labels only; the detail panel shows the rest when a node is opened.
 * Built from data we hold (recommendations, the saved plan, MASCO careers); nothing is invented, and a branch without
 * data is shown muted with what is missing.
 */
import { standingOf, type Standing } from '../recommendation/standing';
import { degreeOptions, diplomaCareers, isDiplomaHolder, payCompared, salaryFor, salaryRange } from './after-diploma';
import { routeOfLevel, type Route } from './paths';

export type Range = { min: number; max: number };

export type NodeInfo =
  | { kind: 'now' }
  | { kind: 'route'; route: Route; count: number }
  /** After Form 3: a school with a subject package (to SPM), or a Kolej Vokasional (to SVM and a diploma). */
  | { kind: 'branch'; branch: 'school' | 'college'; count: number }
  | { kind: 'stream'; branch: 'school' | 'college'; programId: string; fit: 'high' | 'medium' | 'low' | null; colleges: number; campus: string | null }
  | { kind: 'interest' }
  | {
      kind: 'programme';
      programId: string;
      institution: string;
      level: string;
      semesters: number | null;
      eligibility: Standing | null;
      merit: { intakeYear: number; value: number } | null;
    }
  | {
      kind: 'career';
      title: string;
      /** The programme this career hangs from; null under "work now" after a diploma. */
      programId: string | null;
      /** The NEC field the career comes from (MASCO), used to check the choice again on saving. */
      nec: string | null;
      source: 'epanduan' | 'masco';
      code: string | null;
      salary: { qualification: string; amount: number } | null;
      critical: boolean;
      occupations: string[];
    }
  | { kind: 'work'; pay: Range | null; hasResult: boolean; hasField: boolean; count: number }
  | { kind: 'degree'; count: number; hasResult: boolean }
  | { kind: 'both'; compared: { diploma: Range; degree: Range } | null }
  | { kind: 'more'; count: number; href: string };

export interface TreeNode {
  id: string;
  title: string;
  sub: string | null;
  /** On the student's saved plan (drawn green), or a branch without data (drawn muted). */
  tone: 'now' | 'plan' | 'plain' | 'muted';
  info: NodeInfo;
  children: TreeNode[];
  /** A programme whose careers are fetched when it is opened. */
  lazy: boolean;
}

export interface TreeTexts {
  routes: Record<Route, { name: string }>;
  reachable: string;
  noMatch: string;
  eligible: string;
  generalOnly: string;
  almost: string;
  notYet: string;
  more: string;
  takeInterest: string;
  interestFit: Record<'high' | 'medium' | 'low', string>;
  paths: { work: string; degree: string; both: string };
  branches: { school: string; college: string };
  packages: string;
  courses: string;
  colleges: string;
  careers: string;
  degrees: string;
  addResult: string;
  chooseField: string;
  preparing: string;
  bothSub: string;
}

interface Rec {
  programId: string;
  programName: string;
  eligibility: 'eligible' | 'almost' | 'not_yet';
  score: number;
  details: {
    institutionId: string | null;
    studyLevel: string;
    generalOnly?: boolean;
    durationSemesters: number | null;
    averageMerit: { intakeYear: number; value: number } | null;
    interest: { fit: number; level: 'high' | 'medium' | 'low' } | null;
    continuity: { score: number } | null;
    campuses?: string[];
  };
}

interface CareerGroup {
  code: string;
  title: string;
  titleEn: string | null;
  critical: boolean;
  salaries: Array<{ qualification: string; amount: number }>;
  occupations: Array<{ title: string; titleEn: string | null }>;
}

export interface TreeInput {
  level: string;
  higherQualification: string | null;
  nowLabel: string;
  lang: string;
  items: Rec[];
  /** The saved plan: programme id and career label. */
  plan: { programId: string | null; career: string | null };
  /** The plan's programme, so it stays on the tree even when it is not among the top suggestions. */
  planProgramme: { id: string; name: string; studyLevel: string; institutionId: string | null; durationSemesters: number | null } | null;
  institution: (id: string | null) => string;
  /** Whether the institution is a Kolej Vokasional (after Form 3). */
  isCollege: (id: string | null) => boolean;
  /** The institution's short name (UTeM), shown on programme nodes. */
  institutionShort: (id: string | null) => string | null;
  levelName: (studyLevel: string) => string;
  /** After a diploma: the diploma's field, whether a result is saved, and the field's MASCO careers. */
  diploma: { hasResult: boolean; nec: string | null; groups: CareerGroup[] } | null;
  recommendationsHref: string;
  resultsHref: string;
  interestHref: string;
  t: TreeTexts;
}

const PER_ROUTE = 3;
const CAREERS = 4;
const AFTER_SPM: Route[] = ['foundation', 'matriculation', 'stpm', 'diploma', 'tvet'];

/**
 * A programme's name as a node can hold it: without the qualification words every programme on the route shares
 * ("Ijazah Sarjana Muda", "Diploma", "dengan Kepujian"), so "Sains Komputer (Keselamatan Komputer)" tells two apart.
 * The panel shows the full name.
 */
export function shortProgrammeName(name: string): string {
  const short = name
    .replace(/^(ijazah\s+)?sarjana\s+muda\s+(?:(?:dengan|&)\s+)?/i, '')
    .replace(/^(diploma|sijil|asasi|bachelor\s+of|diploma\s+in|foundation\s+in)\s+/i, '')
    .replace(/\s+dengan\s+kepujian\b/gi, '')
    .replace(/\s*\(\s*kepujian\s*\)/gi, '')
    .replace(/\s+with\s+honou?rs\b/gi, '')
    .trim();
  return short || name;
}

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));

export function buildTree(input: TreeInput): TreeNode {
  const root: TreeNode = { id: 'now', title: input.nowLabel, sub: null, tone: 'now', info: { kind: 'now' }, children: [], lazy: false };
  if (input.level === 'form1_3') root.children = streamNodes(input);
  else if (isDiplomaHolder(input.level, input.higherQualification)) root.children = diplomaPaths(input);
  else root.children = routesFor(input.level).map((route) => routeNode(input, route));
  return root;
}

export function routesFor(level: string): Route[] {
  if (level === 'after_certificate') return ['diploma'];
  if (level === 'after_preu') return ['degree'];
  if (level === 'form4_5' || level === 'after_spm') return AFTER_SPM;
  return [];
}

function programmeNode(input: TreeInput, p: { programId: string; programName: string; eligibility: Rec['eligibility'] | null; generalOnly?: boolean; institutionId: string | null; studyLevel: string; durationSemesters: number | null; averageMerit: Rec['details']['averageMerit'] }): TreeNode {
  const { t } = input;
  const standing = p.eligibility && standingOf(p.eligibility, p.generalOnly ?? false);
  const sub = standing === 'general_only' ? t.generalOnly : p.eligibility === 'eligible' ? t.eligible : p.eligibility === 'almost' ? t.almost : p.eligibility === 'not_yet' ? t.notYet : null;
  return {
    id: `p:${p.programId}`,
    title: shortProgrammeName(p.programName),
    sub: [input.institutionShort(p.institutionId), sub].filter(Boolean).join(' · ') || null,
    tone: input.plan.programId === p.programId ? 'plan' : 'plain',
    info: { kind: 'programme', programId: p.programId, institution: input.institution(p.institutionId), level: input.levelName(p.studyLevel), semesters: p.durationSemesters, eligibility: standing, merit: p.averageMerit },
    children: [],
    lazy: true,
  };
}

/** The best reachable programmes on one route, with the plan's programme kept in, and "+N more" when there are more. */
function programmesOn(input: TreeInput, matches: Rec[], route: Route): TreeNode[] {
  const top = matches.slice(0, PER_ROUTE);
  const plan = input.planProgramme;
  const planOnRoute = plan && routeOfLevel(plan.studyLevel) === route && !top.some((m) => m.programId === plan.id);
  const nodes = top.map((m) => programmeNode(input, { ...m, ...m.details }));
  if (planOnRoute) {
    const rec = input.items.find((i) => i.programId === plan.id);
    nodes.unshift(programmeNode(input, { programId: plan.id, programName: plan.name, eligibility: rec?.eligibility ?? null, generalOnly: rec?.details.generalOnly, institutionId: plan.institutionId, studyLevel: plan.studyLevel, durationSemesters: plan.durationSemesters, averageMerit: rec?.details.averageMerit ?? null }));
  }
  const rest = matches.length - top.length;
  if (rest > 0) nodes.push({ id: `more:${route}`, title: fill(input.t.more, { count: rest }), sub: null, tone: 'plain', info: { kind: 'more', count: rest, href: input.recommendationsHref }, children: [], lazy: false });
  return nodes;
}

const reachable = (items: Rec[], route: Route) =>
  items
    .filter((i) => i.eligibility !== 'not_yet' && routeOfLevel(i.details.studyLevel) === route)
    .sort((a, b) => Number(b.eligibility === 'eligible') - Number(a.eligibility === 'eligible') || b.score - a.score);

function routeNode(input: TreeInput, route: Route): TreeNode {
  const matches = reachable(input.items, route);
  const children = programmesOn(input, matches, route);
  const onPlan = children.some((c) => c.tone === 'plan');
  return {
    id: `r:${route}`,
    title: input.t.routes[route].name,
    sub: matches.length ? fill(input.t.reachable, { count: matches.length }) : input.t.noMatch,
    tone: onPlan ? 'plan' : matches.length || children.length ? 'plain' : 'muted',
    info: { kind: 'route', route, count: matches.length },
    children,
    lazy: false,
  };
}

/** A course at a Kolej Vokasional: by its institution, or by its name when it is a general entry without one. */
export const isCollegeCourse = (item: { programName: string; details: { institutionId: string | null } }, isCollege: (institutionId: string | null) => boolean) =>
  item.details.institutionId ? isCollege(item.details.institutionId) : /kolej vokasional|vocational college/i.test(item.programName);

/** After Form 3 there are two ways: a package at a school, then SPM; or a course at a Kolej Vokasional, then SVM and a diploma. */
function streamNodes(input: TreeInput): TreeNode[] {
  const streams = input.items.filter((i) => i.details.studyLevel === 'form4_stream').sort((a, b) => (b.details.interest?.fit ?? -1) - (a.details.interest?.fit ?? -1));
  if (!streams.length) return [{ id: 'interest', title: input.t.takeInterest, sub: null, tone: 'muted', info: { kind: 'interest' }, children: [], lazy: false }];
  const atCollege = (s: Rec) => isCollegeCourse(s, input.isCollege);
  return [branchNode(input, 'school', streams.filter((s) => !atCollege(s))), branchNode(input, 'college', streams.filter(atCollege))];
}

function branchNode(input: TreeInput, branch: 'school' | 'college', options: Rec[]): TreeNode {
  const { t } = input;
  const children = options.slice(0, PER_ROUTE).map((s): TreeNode => {
    const colleges = branch === 'college' && s.details.institutionId ? (s.details.campuses?.length ?? 0) : 0;
    return {
      id: `s:${s.programId}`,
      title: s.programName,
      sub: [s.details.interest ? t.interestFit[s.details.interest.level] : null, colleges > 1 ? fill(t.colleges, { count: colleges }) : colleges ? s.details.campuses![0]! : null].filter(Boolean).join(' · ') || null,
      tone: 'plain',
      info: { kind: 'stream', branch, programId: s.programId, fit: s.details.interest?.level ?? null, colleges, campus: s.details.campuses?.[0] ?? null },
      children: [],
      lazy: false,
    };
  });
  const rest = options.length - children.length;
  if (rest > 0) children.push({ id: `more:${branch}`, title: fill(t.more, { count: rest }), sub: null, tone: 'plain', info: { kind: 'more', count: rest, href: input.recommendationsHref }, children: [], lazy: false });
  return {
    id: `b:${branch}`,
    title: t.branches[branch],
    sub: options.length ? fill(branch === 'college' ? t.courses : t.packages, { count: options.length }) : t.preparing,
    tone: options.length ? 'plain' : 'muted',
    info: { kind: 'branch', branch, count: options.length },
    children,
    lazy: false,
  };
}

/** A MASCO unit group as a career node, with KESUMA's starting salary for the given line. */
export function mascoCareerNode(group: CareerGroup, opts: { lang: string; programId: string | null; nec: string | null; line: 'diploma' | 'degree' | null; onPlan: boolean }): TreeNode {
  const title = opts.lang === 'en' && group.titleEn ? group.titleEn : group.title;
  const line = opts.line;
  const salary = line && salaryFor(group, line) !== null ? (group.salaries.find((s) => (line === 'diploma' ? /diploma/i : /ijazah|degree/i).test(s.qualification)) ?? null) : null;
  return {
    id: `c:${opts.programId ?? 'work'}:${group.code}`,
    title,
    sub: salary ? `RM${salary.amount.toLocaleString('en-MY')}` : null,
    tone: opts.onPlan ? 'plan' : 'plain',
    info: {
      kind: 'career',
      title: group.title,
      programId: opts.programId,
      nec: opts.nec,
      source: 'masco',
      code: group.code,
      salary,
      critical: group.critical,
      occupations: group.occupations.slice(0, 3).map((o) => (opts.lang === 'en' && o.titleEn ? o.titleEn : o.title)),
    },
    children: [],
    lazy: false,
  };
}

/**
 * Careers under one programme: those its official page (ePanduan) lists first, then MASCO groups for its field, up to
 * four, without the same title twice.
 */
export function programmeCareerNodes(p: { programId: string; studyLevel: string; careers: string[]; nec: string | null }, groups: CareerGroup[], lang: string, planCareer: string | null): TreeNode[] {
  const line = p.studyLevel === 'degree' ? 'degree' : p.studyLevel === 'diploma' ? 'diploma' : null;
  const nodes: TreeNode[] = p.careers.slice(0, CAREERS).map((c, i) => ({
    id: `c:${p.programId}:e${i}`,
    title: c,
    sub: null,
    tone: c === planCareer ? 'plan' : 'plain',
    info: { kind: 'career', title: c, programId: p.programId, nec: p.nec, source: 'epanduan', code: null, salary: null, critical: false, occupations: [] },
    children: [],
    lazy: false,
  }));
  const seen = new Set(nodes.map((n) => n.title.toLowerCase()));
  const ranked = line === 'diploma' ? diplomaCareers(groups) : groups;
  for (const g of ranked) {
    if (nodes.length >= CAREERS) break;
    if (seen.has(g.title.toLowerCase())) continue;
    nodes.push(mascoCareerNode(g, { lang, programId: p.programId, nec: p.nec, line, onPlan: g.title === planCareer }));
  }
  return nodes;
}

function diplomaPaths(input: TreeInput): TreeNode[] {
  const { t } = input;
  const d = input.diploma ?? { hasResult: false, nec: null, groups: [] };
  const work = diplomaCareers(d.groups);
  const degrees = degreeOptions(input.items);
  const workChildren = work.slice(0, CAREERS).map((g) => mascoCareerNode(g, { lang: input.lang, programId: null, nec: d.nec, line: 'diploma', onPlan: !input.plan.programId && g.title === input.plan.career }));
  const degreeChildren = programmesOn(input, degrees, 'degree');
  const pay = salaryRange(work, 'diploma');
  const workSub = !d.hasResult ? t.addResult : !d.nec ? t.chooseField : work.length ? fill(t.careers, { count: work.length }) : t.preparing;
  return [
    {
      id: 'path:work',
      title: t.paths.work,
      sub: workSub,
      tone: workChildren.some((c) => c.tone === 'plan') ? 'plan' : work.length ? 'plain' : 'muted',
      info: { kind: 'work', pay, hasResult: d.hasResult, hasField: Boolean(d.nec), count: work.length },
      children: workChildren,
      lazy: false,
    },
    {
      id: 'path:degree',
      title: t.paths.degree,
      sub: !d.hasResult ? t.addResult : degrees.length ? fill(t.degrees, { count: degrees.length }) : t.noMatch,
      tone: degreeChildren.some((c) => c.tone === 'plan') ? 'plan' : degrees.length ? 'plain' : 'muted',
      info: { kind: 'degree', count: degrees.length, hasResult: d.hasResult },
      children: degreeChildren,
      lazy: false,
    },
    { id: 'path:both', title: t.paths.both, sub: t.bothSub, tone: 'plain', info: { kind: 'both', compared: payCompared(work) }, children: [], lazy: false },
  ];
}

/** The ids from the root to the plan's programme (and its career), to open the tree where the student left it. */
export function planPath(root: TreeNode): string[] {
  const walk = (node: TreeNode, trail: string[]): string[] | null => {
    for (const child of node.children) {
      if (child.tone === 'plan' && (child.info.kind === 'programme' || child.info.kind === 'career')) return [...trail, child.id];
      if (child.tone === 'plan') {
        const deeper = walk(child, [...trail, child.id]);
        if (deeper) return deeper;
      }
    }
    return null;
  };
  return walk(root, []) ?? [];
}
