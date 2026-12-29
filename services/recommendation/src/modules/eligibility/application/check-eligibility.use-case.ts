import { Injectable } from '@nestjs/common';
import type { UseCase } from '@edulaunch/ddd';
import type { Caller } from '@edulaunch/nest-kit';
import { DomainError } from '@edulaunch/ddd';
import { GradeScales, asksUniversity } from '@edulaunch/contracts';
import { CatalogueGateway, ProfileGateway } from '../../recommendations/application/ports.js';
import { EligibilityEngine, type Eligibility, type GroupResult } from '../domain/eligibility-engine.js';
import { bestOf, isGeneralOnly, requirementsFor } from '../domain/entry-route.js';
import { suggestImprovements, withGrades, type GradeChange } from '../domain/what-if.js';

/**
 * "Can I enter this programme?" for the signed-in student.
 * - no_requirement: the programme has no verified requirement yet (never guess).
 * - no_route: it has requirements, but none for the student's route (e.g. only "after SPM" for a diploma holder).
 *   `askUniversity`: the route does lead here, but no official requirements are listed for it (A-Level).
 * - no_results: the student has not confirmed the results this route needs.
 * - checked: the outcome, with every rule as data for the web app to explain; when the student is not eligible, the
 *   fewest grade raises that would get them in (checked by the engine), and their grades for trying others.
 */
export type EligibilityAnswer =
  | { state: 'no_requirement' }
  | { state: 'no_route'; routes: string[]; askUniversity: boolean }
  | { state: 'no_results'; entryRoute: string; missing: 'grades' | 'cgpa' }
  | {
      state: 'checked';
      entryRoute: string;
      status: Eligibility;
      isTargetBased: boolean;
      /** Only Syarat Am is published for this route: "eligible" then means the general requirements alone. */
      generalOnly: boolean;
      groups: GroupResult[];
      toConfirm: string[];
      improve: GradeChange[] | null;
      grades: Array<{ subjectId: string; grade: string; scale: string }>;
    };

/** "What if I get B in Mathematics?": grades to try instead of the student's own, never saved. */
export type GradeOverride = { subjectId: string; grade: string };

@Injectable()
export class CheckEligibility implements UseCase<{ caller: Caller; programId: string; overrides?: GradeOverride[] }, EligibilityAnswer> {
  private readonly engine = new EligibilityEngine();

  constructor(
    private readonly profile: ProfileGateway,
    private readonly catalogue: CatalogueGateway,
  ) {}

  async execute({ caller, programId, overrides = [] }: { caller: Caller; programId: string; overrides?: GradeOverride[] }): Promise<EligibilityAnswer> {
    const studentId = await this.profile.studentIdFor(caller);
    const [own, requirements, subjectNames] = await Promise.all([this.profile.snapshot(studentId), this.catalogue.publishedRequirements([programId]), this.catalogue.subjectNames()]);
    const snapshot = withGrades(own, checkedOverrides(own, overrides));
    // NEC fields are only needed for "diploma in a related field" lines.
    const necField = requirements.some((r) => r.rules.some((x) => x.conditionType === 'related_field')) ? await this.catalogue.necFields() : new Map<string, string | null>();
    if (requirements.length === 0) return { state: 'no_requirement' };

    const forRoute = requirementsFor(requirements, snapshot);
    if (forRoute.length === 0) return { state: 'no_route', routes: [...new Set(requirements.map((r) => r.entryRoute))], askUniversity: asksUniversity(own.higherQualification) };

    // Grade rules need grades; CGPA and MUET rules need those numbers.
    const rules = forRoute.flatMap((r) => r.rules);
    const needsGrades = rules.some((r) => r.conditionType === 'min_grade' || r.conditionType === 'key_subject' || r.conditionType === 'min_credits' || r.conditionType === 'subjects_from_list');
    const needsNumbers = rules.some((r) => r.conditionType === 'min_cgpa');
    // Say what is missing: subject grades (SPM after SPM; targets or school results before) or the CGPA.
    if (needsGrades && snapshot.grades.length === 0) return { state: 'no_results', entryRoute: forRoute[0]!.entryRoute, missing: 'grades' };
    if (needsNumbers && snapshot.cgpa === null) return { state: 'no_results', entryRoute: forRoute[0]!.entryRoute, missing: 'cgpa' };

    // One requirement per candidate category of the route: the student is shown the one they come closest to.
    const ctx = { snapshot, subjectNames, necField };
    const { requirement, result } = bestOf(forRoute, (r) => this.engine.check(r, ctx))!;
    const improve = result.status === 'eligible' ? null : suggestImprovements(forRoute, snapshot, ctx, this.engine);
    return {
      state: 'checked',
      entryRoute: requirement.entryRoute,
      status: result.status,
      isTargetBased: snapshot.isTargetBased,
      generalOnly: isGeneralOnly(requirement),
      groups: result.groups,
      toConfirm: result.toConfirm,
      improve,
      grades: snapshot.grades.map((g) => ({ subjectId: g.subjectId, grade: g.grade, scale: g.scale ?? snapshot.gradeScale })),
    };
  }
}

/** Grades to try must be for subjects the student has, on that subject's scale. */
function checkedOverrides(snapshot: EligibilitySnapshot, overrides: GradeOverride[]): GradeOverride[] {
  return overrides.map((o) => {
    const taken = snapshot.grades.find((g) => g.subjectId === o.subjectId);
    if (!taken) throw new DomainError('unknown_subject', 'Only subjects in your results can be changed');
    const grade = o.grade.trim().toUpperCase();
    if (!(GradeScales[taken.scale ?? snapshot.gradeScale] as readonly string[]).includes(grade)) throw new DomainError('invalid_grade', `"${o.grade}" is not a grade for this subject`);
    return { subjectId: o.subjectId, grade };
  });
}

type EligibilitySnapshot = Parameters<typeof withGrades>[0];

