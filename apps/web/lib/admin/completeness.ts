import { EntryRoutes } from '@edulaunch/contracts';
import type { CategoryGroup } from './epanduan-text';
import { requirementSlots } from './requirement-slots';

/**
 * How complete an institution's catalogue data is, slot by slot (one per route and group of ePanduan categories with
 * the same text): whether a requirement is published, waiting or missing, and whether its Syarat Khas has been read
 * from ePanduan. What still needs doing comes out as issues an admin can act on in bulk.
 */
export type SlotState = 'published' | 'in_review' | 'draft' | 'missing';
/** done / pending / failed: as read from ePanduan; unread: never asked for; none: no ePanduan text for the slot. */
export type SpecialState = 'done' | 'pending' | 'failed' | 'unread' | 'none';
/**
 * missing: no requirement for the slot yet. special_failed / special_unread: Syarat Khas still to read.
 * without_special: published with Syarat Am only, while ePanduan has Syarat Khas for it (published before Syarat Khas
 * was read), so students are checked against part of the requirement.
 */
export type Issue = 'missing' | 'special_failed' | 'special_unread' | 'without_special';

export interface ProgrammeInput {
  id: string;
  programCode: string | null;
  name: string;
  status: string;
  entryRoutes: string[];
}

export interface FoundInput {
  code: string;
  categories: Array<{ jenprog: string; category: string; route: string | null; generalRequirements: string | null }>;
}

export interface SpecialInput {
  code: string;
  category: string;
  status: 'pending' | 'done' | 'failed';
  text: string | null;
}

export interface VersionInput {
  id: string;
  programId: string;
  entryRoute: string;
  sourceCategory: string | null;
  versionNo: number;
  status: string;
  hasSpecial: boolean;
}

export interface SlotReport {
  programId: string;
  programmeName: string;
  programCode: string | null;
  route: string;
  category: string | null;
  state: SlotState;
  special: SpecialState;
  issues: Issue[];
  /** The newest published version, when there is one. */
  publishedId: string | null;
  /** The ePanduan text the slot is written from (null without ePanduan). */
  group: CategoryGroup | null;
}

export interface Completeness {
  slots: SlotReport[];
  states: Record<SlotState, number>;
  issues: Record<Issue, number>;
  /** Programmes with no ePanduan reading (added by hand, or not in the latest read). */
  withoutEpanduan: number;
}

const OPEN = ['draft', 'returned', 'in_review'];

export function completeness(programmes: ProgrammeInput[], found: FoundInput[], special: SpecialInput[], versions: VersionInput[]): Completeness {
  const foundByCode = new Map(found.map((f) => [f.code, f]));
  const slots: SlotReport[] = [];
  let withoutEpanduan = 0;
  for (const p of programmes.filter((x) => x.status !== 'archived')) {
    const reading = p.programCode ? foundByCode.get(p.programCode) : undefined;
    if (!reading) {
      withoutEpanduan += 1;
      continue;
    }
    // The routes the programme accepts, as the import set them (all of ePanduan's when none are set).
    const kept = new Set(p.entryRoutes);
    const categories = reading.categories.filter((c) => c.route && (kept.size === 0 || kept.has(c.route)));
    const own = versions.filter((v) => v.programId === p.id).sort((a, b) => b.versionNo - a.versionNo);
    for (const slot of requirementSlots(EntryRoutes, categories, special.filter((s) => s.code === p.programCode), own)) {
      const statuses = slot.versions.map((v) => v.status);
      const state: SlotState = statuses.length === 0 ? 'missing' : statuses.includes('published') ? 'published' : statuses.includes('in_review') ? 'in_review' : 'draft';
      const specialState: SpecialState = slot.group ? (slot.group.special?.status ?? 'unread') : 'none';
      const published = slot.versions.find((v) => v.status === 'published') ?? null;
      const issues: Issue[] = [];
      if (state === 'missing' && slot.group) issues.push('missing');
      if (specialState === 'failed') issues.push('special_failed');
      if (specialState === 'unread') issues.push('special_unread');
      const openDraft = slot.versions.some((v) => OPEN.includes(v.status));
      if (published && !published.hasSpecial && specialState === 'done' && slot.group?.special?.text?.trim() && !openDraft) issues.push('without_special');
      slots.push({ programId: p.id, programmeName: p.name, programCode: p.programCode, route: slot.route, category: slot.category, state, special: specialState, issues, publishedId: published?.id ?? null, group: slot.group });
    }
  }
  const states = { published: 0, in_review: 0, draft: 0, missing: 0 } satisfies Record<SlotState, number>;
  const issues = { missing: 0, special_failed: 0, special_unread: 0, without_special: 0 } satisfies Record<Issue, number>;
  for (const s of slots) {
    states[s.state] += 1;
    for (const i of s.issues) issues[i] += 1;
  }
  return { slots, states, issues, withoutEpanduan };
}
