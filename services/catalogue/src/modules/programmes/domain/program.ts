import { AggregateRoot, DomainError } from '@edulaunch/ddd';
import { StudyModes, type StudyLevel, type StudyMode, tidyCareer, tidyNote, tidyOfficialText } from '@edulaunch/contracts';

export type PublishStatus = 'draft' | 'in_review' | 'returned' | 'published' | 'archived';

/** The details JPT and university prospectuses publish for every programme, so all programmes share one standard. */
export interface ProgramFacts {
  /** JPT / UPU code as the official source writes it (for example UC6522001); no fixed format is enforced yet. */
  programCode: string | null;
  /** The university's own code, for example BELG. */
  internalCode: string | null;
  faculty: string | null;
  /** National Education Code field, for example 0712. */
  necCode: string | null;
  studyMode: StudyMode | null;
  /** Every campus it is offered at, as the official source names them. */
  campuses: string[];
  hasInterview: boolean;
  isStem: boolean;
  isTvet: boolean;
  bumiputeraOnly: boolean;
  /** Awarded jointly with another university. */
  jointDegree: boolean;
  /** Leads to a set degree (for example a foundation programme for one university). */
  feeder: boolean;
  /** Careers it leads to, one per item. */
  careers: string[];
  /** Fees as the official source states them. */
  fees: string | null;
  /** Anything else the official source notes (catatan). */
  note: string | null;
  /** The official page or document these details come from. */
  sourceUrl: string | null;
}

interface ProgramCore {
  institutionId: string | null;
  name: string;
  studyLevel: StudyLevel;
  durationSemesters: number | null;
  fieldIds: string[];
}

/** What an admin or an import supplies; facts left out stay as they were (or empty for a new programme). */
export type ProgramDetails = ProgramCore & Partial<ProgramFacts>;

/** Only the values actually given, so a missing fact never overwrites a saved one with `undefined`. */
const given = <T extends object>(details: T): T => Object.fromEntries(Object.entries(details).filter(([, v]) => v !== undefined)) as T;

/** Facts of a programme nobody has filled in yet. */
export const NO_FACTS: ProgramFacts = {
  programCode: null,
  internalCode: null,
  faculty: null,
  necCode: null,
  studyMode: null,
  campuses: [],
  hasInterview: false,
  isStem: false,
  isTvet: false,
  bumiputeraOnly: false,
  jointDegree: false,
  feeder: false,
  careers: [],
  fees: null,
  note: null,
  sourceUrl: null,
};

export type PendingStatus = 'draft' | 'in_review' | 'returned';

/**
 * Changes to a published programme, kept beside it until an admin publishes them. Students keep seeing the
 * published details meanwhile (like a "changed" entry in a headless CMS). Holds the whole proposed version.
 */
export interface PendingChange {
  details: ProgramCore & ProgramFacts;
  status: PendingStatus;
  preparedBy: string;
  returnReason: string | null;
}

type ProgramProps = ProgramCore &
  ProgramFacts & {
    publishStatus: PublishStatus;
    /** The admin who last changed or sent the draft (the maker); null for programmes loaded from the seed. */
    preparedBy: string | null;
    approvedBy: string | null;
    returnReason: string | null;
    pending: PendingChange | null;
  };

/**
 * A study option students can find.
 * - A new programme is a draft students cannot see until an admin publishes it.
 * - A published programme is changed through a pending change: students keep the published details until the change is
 *   published too.
 * - A published programme can be archived (hidden) and reopened as a draft.
 */
export class Program extends AggregateRoot<string, ProgramProps> {
  static create(id: string, details: ProgramDetails, preparedBy: string | null = null): Program {
    return new Program(id, {
      ...Program.validated({ ...NO_FACTS, ...given(details) }),
      publishStatus: 'draft',
      preparedBy,
      approvedBy: null,
      returnReason: null,
      pending: null,
    });
  }

  static restore(id: string, props: ProgramProps): Program {
    return new Program(id, props);
  }

  get name(): string {
    return this.props.name;
  }

  get studyLevel(): StudyLevel {
    return this.props.studyLevel;
  }

  get status(): PublishStatus {
    return this.props.publishStatus;
  }

  get pending(): PendingChange | null {
    return this.props.pending;
  }

  get isStream(): boolean {
    return this.props.studyLevel === 'form4_stream';
  }

  get isVisibleToStudents(): boolean {
    return this.props.publishStatus === 'published';
  }

  /**
   * Changes a draft at once; a published programme gets a pending change, so students keep the published details until
   * it is published. Before the first publication the institution and level can change too; afterwards they stay.
   */
  edit(by: string, details: Partial<ProgramDetails>): void {
    const status = this.props.publishStatus;
    if (status === 'archived') throw new DomainError('conflict', 'Reopen this archived programme before editing it');
    if (status === 'published') {
      const base = this.props.pending?.details ?? this.liveDetails();
      const next = Program.validated({ ...base, ...given(details), institutionId: this.props.institutionId, studyLevel: this.props.studyLevel });
      this.props.pending = { details: next, status: 'draft', preparedBy: by, returnReason: null };
      return;
    }
    this.props = { ...this.props, ...Program.validated({ ...this.liveDetails(), ...given(details) }), preparedBy: by };
  }

  /** Something students do not see yet: the programme itself, or a change to its details. */
  get hasUnpublished(): boolean {
    return this.isDraft || !!this.props.pending;
  }

  /** Makes the draft, or the pending change of a published programme, what students see. */
  publish(by: string): void {
    if (this.isDraft) {
      this.props = { ...this.props, publishStatus: 'published', approvedBy: by, returnReason: null };
      return;
    }
    if (this.props.publishStatus !== 'published' || !this.props.pending) throw new DomainError('conflict', 'There is nothing to publish');
    this.props = { ...this.props, ...this.props.pending.details, approvedBy: by, pending: null };
  }

  /** Drops the pending change of a published programme; the published details stay. */
  discardChanges(): void {
    if (!this.props.pending) throw new DomainError('conflict', 'There are no changes to discard');
    this.props.pending = null;
  }

  /** Hides a published programme from students (for example, no longer offered). */
  archive(): void {
    if (this.props.publishStatus !== 'published') throw new DomainError('conflict', 'Only a published programme can be archived');
    this.props = { ...this.props, publishStatus: 'archived', pending: null };
  }

  /**
   * Checks the programme may be deleted (the repository removes it with its requirements). Students must never lose
   * a programme they can see: a published one is archived first.
   */
  assertDeletable(): void {
    if (this.props.publishStatus === 'published') throw new DomainError('conflict', 'Archive this programme before deleting it');
  }

  /**
   * Takes a published programme back to a draft to rework it (students stop seeing it until it is published again).
   * A change being prepared becomes the draft, so no edit is lost.
   */
  unpublish(by: string): void {
    if (this.props.publishStatus !== 'published') throw new DomainError('conflict', 'Only a published programme can be unpublished');
    const details = this.props.pending?.details;
    this.props = { ...this.props, ...(details ?? {}), publishStatus: 'draft', preparedBy: by, approvedBy: null, returnReason: null, pending: null };
  }

  /** Brings an archived programme back as a draft, to be published again before students see it. */
  reopen(by: string): void {
    if (this.props.publishStatus !== 'archived') throw new DomainError('conflict', 'Only an archived programme can be reopened');
    this.props = { ...this.props, publishStatus: 'draft', preparedBy: by, approvedBy: null, returnReason: null };
  }

  private liveDetails(): ProgramCore & ProgramFacts {
    const { publishStatus: _s, preparedBy: _p, approvedBy: _a, returnReason: _r, pending: _c, ...details } = this.props;
    return details;
  }

  /** "In review" and "returned" are from when a second admin approved; such rows are drafts now. */
  private get isDraft(): boolean {
    return ['draft', 'in_review', 'returned'].includes(this.props.publishStatus);
  }

  private static validated(d: ProgramCore & ProgramFacts): ProgramCore & ProgramFacts {
    if (d.studyLevel === 'form4_stream' && d.institutionId !== null) {
      throw new DomainError('invalid_program', 'A Form 4 stream does not belong to an institution');
    }
    if (d.studyLevel !== 'form4_stream' && d.institutionId === null) {
      throw new DomainError('invalid_program', 'A programme must belong to an institution');
    }
    const name = d.name.trim();
    if (name.length < 3 || name.length > 160) throw new DomainError('invalid_program', 'Programme name must be 3 to 160 characters');
    if (d.durationSemesters !== null && (!Number.isInteger(d.durationSemesters) || d.durationSemesters < 1 || d.durationSemesters > 16)) {
      throw new DomainError('invalid_program', 'Duration must be 1 to 16 semesters');
    }
    const text = (v: string | null | undefined, max: number, what: string) => {
      const t = v?.trim() || null;
      if (t && t.length > max) throw new DomainError('invalid_program', `${what} must be at most ${max} characters`);
      return t;
    };
    // Items trimmed, empty ones and repeats dropped (case-insensitive), in the order given.
    const list = (items: string[] | undefined, most: number, max: number, what: string) => {
      const seen = new Set<string>();
      const out = (items ?? []).map((x) => x.trim()).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
      if (out.length > most) throw new DomainError('invalid_program', `At most ${most} ${what.toLowerCase()} items`);
      const long = out.find((x) => x.length > max);
      if (long) throw new DomainError('invalid_program', `${what} must be at most ${max} characters`);
      return out;
    };
    const programCode = text(d.programCode, 30, 'Programme code')?.toUpperCase() ?? null;
    if (d.necCode && !/^\d{4}$/.test(d.necCode)) throw new DomainError('invalid_program', 'NEC code has four digits');
    if (d.studyMode && !(StudyModes as readonly string[]).includes(d.studyMode)) throw new DomainError('invalid_program', `Unknown study mode ${d.studyMode}`);
    const sourceUrl = text(d.sourceUrl, 500, 'Source link');
    if (sourceUrl && !/^https?:\/\/\S+$/.test(sourceUrl)) throw new DomainError('invalid_source', 'The source must be a web link (https://…)');
    return {
      ...d,
      name,
      fieldIds: [...new Set(d.fieldIds)],
      programCode,
      internalCode: text(d.internalCode, 20, 'University code'),
      faculty: text(d.faculty, 160, 'Faculty'),
      campuses: list(d.campuses, 20, 120, 'Campus'),
      // ePanduan lists up to a few dozen careers (one programme has over forty); the official list is kept whole.
      careers: list(d.careers?.map(tidyCareer), 100, 120, 'Career'),
      fees: text(d.fees && tidyOfficialText(d.fees), 1000, 'Fees'),
      note: text(d.note && tidyNote(d.note), 2000, 'Note'),
      sourceUrl,
    };
  }
}
