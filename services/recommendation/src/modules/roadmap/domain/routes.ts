import type { ProgramSummary, StudentSnapshot } from '@edulaunch/contracts';
import { requirementsFor } from '../../eligibility/domain/entry-route.js';
import type { GroupResult } from '../../eligibility/domain/eligibility-engine.js';
import type { CatalogueIndex, FieldProgrammes } from './catalogue-index.js';
import type { Checker, Reach } from './checker.js';
import { ENTRY_ROUTE, leadsToWork, walk, type Qualification } from './progression.js';

/**
 * Where the student stands for a step or a route:
 * - eligible / almost / not_yet: checked against published requirements;
 * - verify: nothing published decides it (KPM's matriculation intake, STPM entry, Syarat Khas for diploma holders);
 * - later: known conditions on results the student will only have after the step before;
 * - no_results: published conditions exist, and the student has not entered the results they need.
 */
export type Standing = 'eligible' | 'almost' | 'not_yet' | 'verify' | 'later' | 'no_results';

/** What a degree asks of students coming from the step before it. */
export interface DegreeConditions {
  /** Degrees in the field that publish requirements for this route. */
  programmes: number;
  cgpa: { lowest: number; demanding: number } | null;
  muet: { lowest: number; demanding: number } | null;
  streams: Array<{ stream: string; count: number }>;
  /** Only general conditions are published for this route (diploma, DVM, DKM). */
  generalOnly: boolean;
}

export interface RouteStep {
  qualification: Qualification;
  standing: Standing;
  /** Counts over the published programmes of this step; null when none is published. */
  reach: Reach | null;
  conditions: DegreeConditions | null;
  /** A student can start work with it, without going on. */
  work: boolean;
}

export interface FieldRoute {
  /** The first qualification after the student's own, e.g. "foundation"; names the route. */
  key: Qualification;
  steps: RouteStep[];
  standing: Exclude<Standing, 'later'>;
  /** SPM conditions of the degrees at the end of the route, checked now (before SPM ends the student's choices). */
  spm: Reach | null;
  /** The student's SPM opens only a few of the degrees at the end, so other routes come before this one. */
  narrow: boolean;
}

/** ePanduan's categories for matriculation candidates; the others are for foundation students (M social science, V TVET). */
const CATEGORIES: Partial<Record<Qualification, readonly string[]>> = { matriculation: ['N', 'P'] };
/** The best route first when two stand the same. */
const ORDER: readonly Qualification[] = ['degree', 'foundation', 'matriculation', 'stpm', 'dvm', 'diploma', 'dkm', 'certificate', 'skm'];
const RANK: Record<Standing, number> = { eligible: 0, almost: 1, no_results: 2, verify: 2, later: 2, not_yet: 3 };
/** Fewer open degrees than this and a route is a narrow door: another route the student can take comes before it. */
const NARROW = 0.25;

const standingOf = (reach: Reach): 'eligible' | 'almost' | 'not_yet' => (reach.eligible ? 'eligible' : reach.almost ? 'almost' : 'not_yet');
const worse = <S extends Standing>(a: S, b: S): S => (RANK[a] >= RANK[b] ? a : b);

/** Which steps a field supports, from what its programmes publish. */
/** A skills or vocational route is offered to a student who has not chosen it only where a fair share of the degrees take it. */
const FAIR_SHARE = 0.25;

export function supports(index: CatalogueIndex, field: FieldProgrammes, start: Qualification) {
  const accepts = (from: Qualification) => {
    const route = ENTRY_ROUTE[from];
    return !!route && index.accepting(field, route, CATEGORIES[from]).length > 0;
  };
  const fairly = (q: 'dvm' | 'dkm') => {
    const count = index.accepting(field, q).length;
    return ['skm', 'svm'].includes(start) ? count > 0 : count > 0 && count >= field.degrees.length * FAIR_SHARE;
  };
  return (from: Qualification, to: Qualification): boolean => {
    switch (to) {
      case 'degree':
        // No requirement is published for these, but every one of them is a pre-university qualification.
        if (from === 'a_level' || from === 'ib' || from === 'stam') return field.degrees.length > 0;
        return accepts(from);
      case 'foundation':
        return field.foundations.length > 0 && accepts('foundation');
      case 'matriculation':
      case 'stpm':
        return accepts(to);
      case 'diploma':
        // Skills and vocational certificates continue to DKM and DVM; the diploma is drawn for those who hold one.
        return field.diplomas.length > 0 && (!['skm', 'svm'].includes(from) || start === from);
      case 'certificate':
        // Offered where the field is a practical one and there is a certificate to choose.
        return field.certificates.length > 0 && field.diplomas.length > 0 && (fairly('dkm') || fairly('dvm'));
      case 'skm':
        // A way in without one course to choose is no way in.
        return fairly('dkm') && (!index.skillsRead || field.skills.some((c) => c.level < 4));
      case 'dkm':
        return fairly('dkm');
      case 'vocational_college':
        return fairly('dvm') && (!index.collegesPlaced || field.colleges.length > 0);
      case 'svm':
      case 'dvm':
        return fairly('dvm');
      default:
        return true;
    }
  };
}

const FROM_SPM: ReadonlySet<Qualification> = new Set(['spm', 'upper_secondary', 'lower_secondary']);

export class RouteFinder {
  constructor(
    private readonly index: CatalogueIndex,
    private readonly checker: Checker,
    private readonly start: Qualification,
    private readonly has: { spm: boolean; cgpa: boolean; muet: boolean; verified: boolean },
  ) {}

  private get snapshot(): StudentSnapshot {
    return this.checker.ctx.snapshot;
  }

  /** Every supported route into the field, the most suitable first. */
  find(field: FieldProgrammes): FieldRoute[] {
    const routes = walk(this.start, supports(this.index, field, this.start)).map((path) => this.route(field, path));
    return routes.sort((a, b) => Number(a.standing === 'not_yet') - Number(b.standing === 'not_yet') || Number(a.narrow) - Number(b.narrow) || RANK[a.standing] - RANK[b.standing] || ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
  }

  private route(field: FieldProgrammes, path: Qualification[]): FieldRoute {
    const last = path[path.length - 1]!;
    const beforeDegree = last === 'degree' ? path[path.length - 2]! : null;
    // A diploma holder's degree does not check SPM subjects beyond the general ones; the other routes do.
    const throughSpm = FROM_SPM.has(this.start) && beforeDegree !== null && ['foundation', 'matriculation', 'stpm'].includes(beforeDegree);
    const spm = throughSpm && this.has.spm ? this.checker.reach(field.degrees, (p) => this.index.spmDoor(p.id, ENTRY_ROUTE[beforeDegree]!, CATEGORIES[beforeDegree])) : null;

    const steps = path.slice(1).map((qualification, i) => this.step(field, path[i]!, qualification, i === 0));
    // SPM itself is a step for school students: they are judged on what follows it.
    const first = steps.find((s) => !['upper_secondary', 'spm', 'vocational_college', 'svm'].includes(s.qualification) || s.qualification === last) ?? steps[0]!;
    let standing: Standing = first.standing === 'later' ? 'verify' : first.standing;
    // Form 1–3 have no SPM to check: nothing about these routes is decided yet.
    if (this.start === 'lower_secondary') standing = 'verify';
    else if (throughSpm) standing = spm ? worse(standing, standingOf(spm)) : this.has.verified ? 'no_results' : 'verify';
    const key = steps.find((s) => !['upper_secondary', 'spm', 'vocational_college', 'svm'].includes(s.qualification))?.qualification ?? steps[0]!.qualification;
    const narrow = spm !== null && spm.total > 0 && (spm.eligible + spm.almost) / spm.total < NARROW;
    return { key, steps, standing: standing as FieldRoute['standing'], spm, narrow };
  }

  private step(field: FieldProgrammes, from: Qualification, qualification: Qualification, next: boolean): RouteStep {
    const base = { qualification, reach: null, conditions: null, work: leadsToWork(qualification) };
    const checksSpm = FROM_SPM.has(this.start) && FROM_SPM.has(from);
    switch (qualification) {
      case 'foundation':
      case 'diploma': {
        const programmes = qualification === 'diploma' ? field.diplomas : field.foundations;
        if (!this.has.verified) return { ...base, standing: 'verify' };
        if (this.start === 'lower_secondary') return { ...base, standing: 'later' };
        if (!checksSpm && !next) return { ...base, standing: 'later' };
        if (!this.has.spm) return { ...base, standing: 'no_results' };
        const reach = this.checker.reach(programmes, (p) => this.requirementsOf(p));
        return { ...base, reach, standing: reach.total ? standingOf(reach) : 'verify' };
      }
      case 'degree':
        return this.degree(field, from, next);
      default:
        // School, KPM's matriculation, Form 6, certificates and skills certificates: no published requirement is held.
        return { ...base, standing: 'verify' };
    }
  }

  private degree(field: FieldProgrammes, from: Qualification, next: boolean): RouteStep {
    const route = ENTRY_ROUTE[from];
    const accepting = route ? this.index.accepting(field, route, CATEGORIES[from]) : [];
    const generalOnly = ['diploma', 'dvm', 'dkm'].includes(from);
    const conditions: DegreeConditions | null = accepting.length
      ? { programmes: accepting.length, ...this.index.numbers(field, route!), streams: this.index.streams(field, route!, CATEGORIES[from]), generalOnly }
      : null;
    const base = { qualification: 'degree' as const, conditions, work: true, reach: null };
    if (!conditions) return { ...base, standing: 'verify' };
    if (!next) return { ...base, standing: 'later' };
    if (!generalOnly && (!this.has.cgpa || !this.has.spm)) return { ...base, standing: 'no_results' };
    // Every degree asks for MUET: without a band nothing is met or missed yet.
    if (!this.has.muet || (!this.has.spm && from === 'diploma')) return { ...base, standing: 'no_results' };
    const reach = this.checker.reach(accepting, (p) => this.requirementsOf(p));
    const standing = standingOf(reach);
    // Meeting Syarat Am is not yet entry: the university's own conditions for diploma holders are not published to us.
    return { ...base, reach, standing: standing === 'eligible' && generalOnly ? 'verify' : standing };
  }

  private requirementsOf(p: ProgramSummary) {
    return requirementsFor(this.index.requirements(p.id), this.snapshot);
  }
}

/** Conditions the student does not meet yet, of a reach's closest programme. */
export const unmet = (groups: GroupResult[]): GroupResult[] => groups.filter((g) => !g.passed && !g.rules.some((r) => r.unknown));
