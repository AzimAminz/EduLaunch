import { AggregateRoot, DomainError, createEvent } from '@edulaunch/ddd';
import { Events, NEC_CODE, isEntryRoute, type RequirementPart, type RequirementRuleDto, type ConditionType } from '@edulaunch/contracts';

export type ReviewStatus = 'draft' | 'in_review' | 'returned' | 'published' | 'archived';

export interface RequirementRule {
  id: string;
  orGroup: number;
  conditionType: ConditionType;
  subjectId: string | null;
  minGrade: string | null;
  minValue: number | null;
  officialText: string | null;
  part: RequirementPart;
  section: string | null;
  subjectIds: string[];
  minCount: number | null;
  /** related_field: the NEC fields the earlier diploma or certificate must be in. */
  necCodes: string[];
  position: number;
}

/** A line's layout fields when it has none of its own (Syarat Khas, no section, first place). */
export const LINE_DEFAULTS = { part: 'special', section: null, subjectIds: [], minCount: null, necCodes: [], position: 0 } as const satisfies Pick<
  RequirementRule,
  'part' | 'section' | 'subjectIds' | 'minCount' | 'necCodes' | 'position'
>;

interface RequirementProps {
  programId: string;
  entryRoute: string;
  versionNo: number;
  /** The official page or document the rules come from; needed before review. */
  sourceUrl: string | null;
  /** The official candidate category the rules come from (ePanduan, e.g. "stpm:S"). */
  sourceCategory: string | null;
  preparedBy: string;
  approvedBy: string | null;
  status: ReviewStatus;
  returnReason: string | null;
  rules: RequirementRule[];
}

// Syarat Am and Syarat Khas together, one rule per line.
const MAX_RULES = 80;
const MAX_LIST = 40;
const MAX_NEC = 30;
/** Lines that are read, not checked: each stands alone in its group, so it can never make an "ATAU" pass. */
const UNCHECKED: readonly ConditionType[] = ['declaration', 'note'];

/** Allowed minimum values per rule type: CGPA 0–4, MUET band 1–6, number of credits 1–20. */
const VALUE_RANGES: Partial<Record<ConditionType, { min: number; max: number; integer?: boolean }>> = {
  min_cgpa: { min: 0, max: 4 },
  min_muet: { min: 1, max: 6 },
  min_credits: { min: 1, max: 20, integer: true },
};

export interface DraftInput {
  programId: string;
  entryRoute: string;
  versionNo: number;
  sourceUrl?: string | null;
  sourceCategory?: string | null;
  preparedBy: string;
  rules: RequirementRule[];
}

/**
 * Entry requirements for one programme and entry route, versioned.
 * Workflow: draft → in_review → published (or returned → draft). A different admin must approve.
 * Only the admin who prepared a draft edits it; a published version is changed by drafting the next one.
 */
export class Requirement extends AggregateRoot<string, RequirementProps> {
  static draft(id: string, input: DraftInput): Requirement {
    if (!isEntryRoute(input.entryRoute)) throw new DomainError('invalid_rule', `Unknown entry route ${input.entryRoute}`);
    const req = new Requirement(id, { ...input, sourceUrl: null, sourceCategory: input.sourceCategory ?? null, approvedBy: null, status: 'draft', returnReason: null, rules: [] });
    req.setSource(input.sourceUrl ?? null);
    req.replaceRules(input.rules);
    return req;
  }

  /** The next version of a published requirement, starting from its rules (new rule IDs from `newId`). */
  static nextVersion(id: string, from: Requirement, versionNo: number, preparedBy: string, newId: () => string): Requirement {
    const p = from.props;
    return Requirement.draft(id, {
      programId: p.programId,
      entryRoute: p.entryRoute,
      versionNo,
      sourceUrl: p.sourceUrl,
      sourceCategory: p.sourceCategory,
      preparedBy,
      rules: p.rules.map((r) => ({ ...r, id: newId() })),
    });
  }

  static restore(id: string, props: RequirementProps): Requirement {
    return new Requirement(id, props);
  }

  get status(): ReviewStatus {
    return this.props.status;
  }

  get rules(): readonly RequirementRule[] {
    return this.props.rules;
  }

  get programId(): string {
    return this.props.programId;
  }

  get sourceCategory(): string | null {
    return this.props.sourceCategory;
  }

  get entryRoute(): string {
    return this.props.entryRoute;
  }

  get preparedBy(): string {
    return this.props.preparedBy;
  }

  get sourceUrl(): string | null {
    return this.props.sourceUrl;
  }

  /**
   * An admin changes the rules and source of a draft (or a returned one). As with programmes, any admin may carry on
   * another's draft and then becomes its preparer, so another admin still approves it.
   */
  edit(by: string, input: { rules: RequirementRule[]; sourceUrl: string | null; sourceCategory?: string | null }): void {
    this.assertEditable();
    this.props.preparedBy = by;
    this.setSource(input.sourceUrl);
    if (input.sourceCategory !== undefined) {
      const category = input.sourceCategory?.trim() || null;
      if (category && category.length > 20) throw new DomainError('invalid_rule', 'The source category has at most 20 characters');
      this.props.sourceCategory = category;
    }
    this.replaceRules(input.rules);
  }

  /** Checks the preparer may throw this draft away (the repository deletes it). Published versions stay. */
  assertDiscardable(by: string): void {
    this.assertEditable();
    if (by !== this.props.preparedBy) throw new DomainError('forbidden', 'Only the admin who prepared this draft can discard it');
  }

  replaceRules(rules: RequirementRule[]): void {
    this.assertEditable();
    if (rules.length > MAX_RULES) throw new DomainError('invalid_rule', `At most ${MAX_RULES} rules per requirement`);
    for (const rule of rules) {
      if (!rule.officialText?.trim()) throw new DomainError('missing_evidence', 'Every rule needs the sentence from the official source');
      if (!Number.isInteger(rule.orGroup) || rule.orGroup < 1) throw new DomainError('invalid_rule', 'Group numbers start at 1');
      if ((rule.conditionType === 'min_grade' || rule.conditionType === 'key_subject') && (!rule.subjectId || !rule.minGrade)) {
        throw new DomainError('invalid_rule', 'A grade rule needs a subject and a minimum grade');
      }
      if (rule.part !== 'general' && rule.part !== 'special') throw new DomainError('invalid_rule', 'A line is Syarat Am (general) or Syarat Khas (special)');
      if (rule.section && rule.section.trim().length > 60) throw new DomainError('invalid_rule', 'A section name has at most 60 characters');
      if (rule.conditionType === 'subjects_from_list') {
        const count = rule.minCount ?? 0;
        if (!rule.minGrade || rule.subjectIds.length === 0 || rule.subjectIds.length > MAX_LIST) {
          throw new DomainError('invalid_rule', `A subject list needs a grade and 1 to ${MAX_LIST} subjects`);
        }
        if (!Number.isInteger(count) || count < 1 || count > rule.subjectIds.length) {
          throw new DomainError('invalid_rule', 'How many subjects is between 1 and the number of subjects listed');
        }
      }
      if (rule.conditionType === 'related_field') {
        const codes = rule.necCodes ?? [];
        if (codes.length === 0 || codes.length > MAX_NEC || codes.some((c) => !NEC_CODE.test(c))) {
          throw new DomainError('invalid_rule', `A related-field line needs 1 to ${MAX_NEC} NEC fields (four digits each)`);
        }
      }
      if (UNCHECKED.includes(rule.conditionType) && rules.some((other) => other !== rule && other.orGroup === rule.orGroup)) {
        throw new DomainError('invalid_rule', 'A note or a declaration stands alone, not as an alternative');
      }
      const range = VALUE_RANGES[rule.conditionType];
      if (range) {
        const v = rule.minValue;
        if (v === null) throw new DomainError('invalid_rule', `${rule.conditionType} needs a minimum value`);
        if (v < range.min || v > range.max || (range.integer && !Number.isInteger(v))) {
          throw new DomainError('invalid_rule', `${rule.conditionType} must be between ${range.min} and ${range.max}`);
        }
      }
    }
    this.props.rules = rules.map((r) => ({
      ...r,
      officialText: r.officialText!.trim(),
      section: r.section?.trim() || null,
      subjectIds: [...new Set(r.subjectIds)],
      // NEC fields belong to related-field lines only.
      necCodes: r.conditionType === 'related_field' ? [...new Set(r.necCodes ?? [])] : [],
    }));
  }

  /** Sends a draft for review; whoever sends it becomes its preparer (and so cannot approve it, unless a super admin). */
  submitForReview(by: string): void {
    this.assertEditable();
    if (this.props.rules.length === 0) throw new DomainError('invalid_rule', 'Add at least one rule before submitting');
    if (!this.props.sourceUrl) throw new DomainError('missing_evidence', 'Add the link to the official source before submitting');
    this.props.preparedBy = by;
    this.props.status = 'in_review';
    this.props.returnReason = null;
  }

  returnToPreparer(by: string, reason: string): void {
    this.assertInReview(by);
    if (reason.trim().length < 5) throw new DomainError('reason_required', 'Explain what needs to change');
    this.props.status = 'returned';
    this.props.returnReason = reason.trim();
  }

  /** `ownWork`: a super admin may approve what they prepared themselves; everyone else needs another admin. */
  approve(by: string, ownWork: 'allowed' | 'forbidden' = 'forbidden'): void {
    this.assertInReview(by, ownWork);
    this.props.status = 'published';
    this.props.approvedBy = by;
    this.record(createEvent(Events.RequirementPublished, { programId: this.props.programId, requirementId: this.id, versionNo: this.props.versionNo }));
  }

  toPublishedDto(): { requirementId: string; programId: string; entryRoute: string; versionNo: number; sourceCategory: string | null; rules: RequirementRuleDto[] } {
    return {
      requirementId: this.id,
      programId: this.props.programId,
      entryRoute: this.props.entryRoute,
      versionNo: this.props.versionNo,
      sourceCategory: this.props.sourceCategory,
      rules: [...this.props.rules],
    };
  }

  private setSource(url: string | null): void {
    const value = url?.trim() || null;
    if (value && (!/^https?:\/\/\S+$/.test(value) || value.length > 500)) throw new DomainError('invalid_source', 'The source must be a web link (https://…)');
    this.props.sourceUrl = value;
  }

  private assertEditable(): void {
    if (this.props.status !== 'draft' && this.props.status !== 'returned') {
      throw new DomainError('conflict', `A ${this.props.status} requirement cannot be edited; create a new version`);
    }
  }

  private assertInReview(by: string, ownWork: 'allowed' | 'forbidden' = 'forbidden'): void {
    if (this.props.status !== 'in_review') throw new DomainError('conflict', 'This draft is not waiting for review');
    if (ownWork === 'forbidden' && by === this.props.preparedBy) throw new DomainError('forbidden', 'Another admin must review this draft');
  }
}
