import { Inject, Injectable } from '@nestjs/common';
import { DomainError, NotFoundError, type UseCase } from '@edulaunch/ddd';
import { EventBus } from '@edulaunch/nest-kit';
import { hasSubjectGrades, isValidGrade, type PublishedRequirement, type RecordQualification } from '@edulaunch/contracts';
import { randomUUID } from 'node:crypto';
import { Requirement, type RequirementRule } from '../domain/requirement.js';
import { RequirementRepository } from '../domain/requirement.repository.js';

export interface DraftInput {
  programId: string;
  entryRoute: string;
  /** The official candidate category the requirement is for (ePanduan, e.g. "stpm:S"); null when there is none. */
  sourceCategory?: string | null;
  sourceUrl?: string | null;
  rules: Omit<RequirementRule, 'id'>[];
  adminId: string;
}

/**
 * Grade rules must name a known subject and a grade from that subject's scale (SPM A+–G, STPM A–F…); related-field
 * lines must name NEC fields the catalogue knows.
 */
async function checkGrades(requirements: RequirementRepository, rules: Omit<RequirementRule, 'id'>[]) {
  const codes = [...new Set(rules.flatMap((r) => (r.conditionType === 'related_field' ? (r.necCodes ?? []) : [])))];
  const knownCodes = await requirements.knownNecCodes(codes);
  const unknownCode = codes.find((c) => !knownCodes.has(c));
  if (unknownCode) throw new DomainError('invalid_rule', `${unknownCode} is not an NEC field`);
  const ids = [...new Set(rules.flatMap((r) => [r.subjectId, ...(r.subjectIds ?? [])]).filter((id): id is string => !!id))];
  const known = await requirements.subjectQualifications(ids);
  for (const rule of rules) {
    for (const subjectId of [rule.subjectId, ...(rule.subjectIds ?? [])]) {
      if (!subjectId) continue;
      const qualification = known.get(subjectId) as RecordQualification | undefined;
      if (!qualification) throw new DomainError('invalid_rule', 'Choose subjects from the list');
      if (rule.minGrade && hasSubjectGrades(qualification) && !isValidGrade(qualification, rule.minGrade)) {
        throw new DomainError('invalid_rule', `${rule.minGrade} is not a grade for this subject`);
      }
    }
  }
}

/**
 * Starts a draft for a programme, route and candidate category (STPM Sains and STPM Sastera can differ). When a
 * version is already published, the draft starts from its rules (the admin changes what changed). Only one open
 * draft per programme, route and category at a time.
 */
@Injectable()
export class CreateRequirementDraft implements UseCase<DraftInput, { id: string; versionNo: number }> {
  constructor(private readonly requirements: RequirementRepository) {}

  async execute(input: DraftInput) {
    if (!(await this.requirements.programExists(input.programId))) throw new NotFoundError('Programme', input.programId);
    const category = input.sourceCategory ?? null;
    const open = await this.requirements.findOpen(input.programId, input.entryRoute, category);
    if (open) throw new DomainError('draft_exists', `A draft for this route already exists (${open.id})`);
    await checkGrades(this.requirements, input.rules);

    const versionNo = await this.requirements.nextVersionNo(input.programId, input.entryRoute, category);
    const published = input.rules.length === 0 ? await this.requirements.findLatestPublished(input.programId, input.entryRoute, category) : null;
    const req = published
      ? Requirement.nextVersion(randomUUID(), published, versionNo, input.adminId, randomUUID)
      : Requirement.draft(randomUUID(), {
          programId: input.programId,
          entryRoute: input.entryRoute,
          versionNo,
          sourceUrl: input.sourceUrl ?? null,
          sourceCategory: category,
          preparedBy: input.adminId,
          rules: input.rules.map((r) => ({ ...r, id: randomUUID() })),
        });
    await this.requirements.save(req);
    return { id: req.id, versionNo };
  }
}

export interface EditDraftInput {
  id: string;
  adminId: string;
  sourceUrl: string | null;
  sourceCategory?: string | null;
  rules: Omit<RequirementRule, 'id'>[];
}

@Injectable()
export class EditRequirementDraft implements UseCase<EditDraftInput, { status: string }> {
  constructor(private readonly requirements: RequirementRepository) {}

  async execute(input: EditDraftInput) {
    const req = await this.requirements.findById(input.id);
    if (!req) throw new NotFoundError('Requirement', input.id);
    await checkGrades(this.requirements, input.rules);
    // The category is what the requirement is for, set when it starts; editing never moves it to another one.
    req.edit(input.adminId, { sourceUrl: input.sourceUrl, sourceCategory: req.sourceCategory ?? input.sourceCategory, rules: input.rules.map((r) => ({ ...r, id: randomUUID() })) });
    await this.requirements.save(req);
    return { status: req.status };
  }
}

@Injectable()
export class DiscardRequirementDraft implements UseCase<{ id: string; adminId: string }, void> {
  constructor(private readonly requirements: RequirementRepository) {}

  async execute({ id, adminId }: { id: string; adminId: string }) {
    const req = await this.requirements.findById(id);
    if (!req) throw new NotFoundError('Requirement', id);
    req.assertDiscardable(adminId);
    await this.requirements.delete(id);
  }
}

export interface CopyInput {
  /** The requirement to copy from. */
  id: string;
  programIds: string[];
  adminId: string;
  /** general: only the Syarat Am lines, into each programme's own requirement (its Syarat Khas stays); all: every line. */
  part: 'general' | 'all';
}

export type CopySkip = 'not_found' | 'same_programme' | 'other_institution' | 'draft_exists';
export interface CopyResult {
  created: Array<{ programId: string; id: string; versionNo: number }>;
  skipped: Array<{ programId: string; reason: CopySkip }>;
}

/**
 * "Use for other programmes": one requirement's lines (usually the Syarat Am, which a university sets per route) copied
 * into other programmes of the same institution, each as a new draft for the same route and candidate category. The
 * drafts go through review like any other, so another admin still checks every programme. A programme that already
 * has an open draft for that route is skipped, never overwritten.
 */
@Injectable()
export class CopyRequirementToProgrammes implements UseCase<CopyInput, CopyResult> {
  constructor(private readonly requirements: RequirementRepository) {}

  async execute(input: CopyInput): Promise<CopyResult> {
    const source = await this.requirements.findById(input.id);
    if (!source) throw new NotFoundError('Requirement', input.id);
    const copied = source.rules.filter((r) => input.part === 'all' || r.part === 'general');
    if (copied.length === 0) throw new DomainError('invalid_rule', 'This requirement has no Syarat Am lines to copy');

    const targets = [...new Set(input.programIds)];
    const institutions = await this.requirements.institutionsOf([source.programId, ...targets]);
    const home = institutions.get(source.programId) ?? null;
    const out: CopyResult = { created: [], skipped: [] };
    for (const programId of targets) {
      if (programId === source.programId) {
        out.skipped.push({ programId, reason: 'same_programme' });
        continue;
      }
      if (!institutions.has(programId)) {
        out.skipped.push({ programId, reason: 'not_found' });
        continue;
      }
      if (!home || institutions.get(programId) !== home) {
        out.skipped.push({ programId, reason: 'other_institution' });
        continue;
      }
      const category = source.sourceCategory;
      if (await this.requirements.findOpen(programId, source.entryRoute, category)) {
        out.skipped.push({ programId, reason: 'draft_exists' });
        continue;
      }
      // The programme's own published lines stay, except the part being replaced; copied groups come after them.
      const own = input.part === 'all' ? [] : ((await this.requirements.findLatestPublished(programId, source.entryRoute, category))?.rules.filter((r) => r.part !== 'general') ?? []);
      const offset = Math.max(0, ...own.map((r) => r.orGroup));
      const rules = [...own.map((r) => ({ ...r, id: randomUUID() })), ...copied.map((r) => ({ ...r, id: randomUUID(), orGroup: r.orGroup + offset }))];
      const versionNo = await this.requirements.nextVersionNo(programId, source.entryRoute, category);
      const draft = Requirement.draft(randomUUID(), {
        programId,
        entryRoute: source.entryRoute,
        versionNo,
        sourceUrl: source.sourceUrl,
        sourceCategory: category,
        preparedBy: input.adminId,
        rules,
      });
      await this.requirements.save(draft);
      out.created.push({ programId, id: draft.id, versionNo });
    }
    return out;
  }
}

export type ReviewAction = { action: 'submit' } | { action: 'approve' } | { action: 'return'; reason: string };

/** One entry point for the review workflow so the rules stay in the aggregate. */
@Injectable()
export class ReviewRequirement implements UseCase<{ id: string; adminId: string; superAdmin?: boolean } & ReviewAction, { status: string }> {
  constructor(
    private readonly requirements: RequirementRepository,
    @Inject(EventBus) private readonly events: EventBus,
  ) {}

  async execute(input: { id: string; adminId: string; superAdmin?: boolean } & ReviewAction) {
    const req = await this.requirements.findById(input.id);
    if (!req) throw new NotFoundError('Requirement', input.id);

    if (input.action === 'submit') req.submitForReview(input.adminId);
    else if (input.action === 'approve') req.approve(input.adminId, input.superAdmin ? 'allowed' : 'forbidden');
    else req.returnToPreparer(input.adminId, input.reason);

    await this.requirements.save(req);
    await this.events.publish(req.pullEvents());
    return { status: req.status };
  }
}

@Injectable()
export class GetPublishedRequirements implements UseCase<{ programIds: string[] }, PublishedRequirement[]> {
  constructor(private readonly requirements: RequirementRepository) {}

  async execute({ programIds }: { programIds: string[] }) {
    const found = await this.requirements.findPublished(programIds);
    return found.map((r) => r.toPublishedDto());
  }
}
