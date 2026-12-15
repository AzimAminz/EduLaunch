import { describe, expect, it } from 'vitest';
import { LINE_DEFAULTS, Requirement, type RequirementRule } from '../domain/requirement.js';
import { RequirementRepository } from '../domain/requirement.repository.js';
import { CopyRequirementToProgrammes } from './requirement-workflow.use-cases.js';

const line = (id: string, part: 'general' | 'special', orGroup: number, text: string): RequirementRule => ({
  id,
  orGroup,
  conditionType: 'note',
  subjectId: null,
  minGrade: null,
  minValue: null,
  officialText: text,
  ...LINE_DEFAULTS,
  part,
});

/** Just enough of the repository to copy requirements between programmes. */
class MemoryRequirements extends RequirementRepository {
  saved: Requirement[] = [];
  constructor(
    private readonly all: Requirement[],
    private readonly institutionOf: Record<string, string>,
  ) {
    super();
  }
  async findById(id: string) {
    return this.all.find((r) => r.id === id) ?? null;
  }
  async findPublished() {
    return [];
  }
  async nextVersionNo(programId: string) {
    return this.all.filter((r) => r.programId === programId).length + 1;
  }
  async save(r: Requirement) {
    this.saved.push(r);
  }
  async delete() {}
  async findOpenOf(programId: string) {
    return this.all.filter((r) => r.programId === programId && r.status !== 'published');
  }
  async findOpen(programId: string, entryRoute: string) {
    return this.all.find((r) => r.programId === programId && r.entryRoute === entryRoute && r.status !== 'published') ?? null;
  }
  async findLatestPublished(programId: string, entryRoute: string) {
    return this.all.find((r) => r.programId === programId && r.entryRoute === entryRoute && r.status === 'published') ?? null;
  }
  async programExists(programId: string) {
    return programId in this.institutionOf;
  }
  async subjectQualifications() {
    return new Map<string, string>();
  }
  async knownNecCodes(codes: string[]) {
    return new Set(codes);
  }
  async institutionsOf(programIds: string[]) {
    return new Map(programIds.filter((id) => id in this.institutionOf).map((id) => [id, this.institutionOf[id]!]));
  }
}

const published = (id: string, programId: string, rules: RequirementRule[]) => {
  const r = Requirement.draft(id, { programId, entryRoute: 'stpm', versionNo: 1, sourceUrl: 'https://epanduan.example/ua', preparedBy: 'aina', rules });
  r.publish('badrul');
  return r;
};

describe('CopyRequirementToProgrammes', () => {
  const source = published('src', 'cs', [line('g1', 'general', 1, 'Lulus STPM'), line('g2', 'general', 2, 'MUET Band 3'), line('s1', 'special', 3, 'Gred B Matematik')]);

  it("copies the Syarat Am lines into another programme's own requirement, keeping its Syarat Khas", async () => {
    const target = published('tgt', 'se', [line('x1', 'general', 1, 'old general'), line('x2', 'special', 2, 'Gred C Fizik')]);
    const repo = new MemoryRequirements([source, target], { cs: 'utem', se: 'utem' });
    const out = await new CopyRequirementToProgrammes(repo).execute({ id: 'src', programIds: ['se'], adminId: 'chong', part: 'general' });

    expect(out.created).toHaveLength(1);
    const draft = repo.saved[0]!;
    expect(draft.status).toBe('draft');
    expect(draft.programId).toBe('se');
    expect(draft.preparedBy).toBe('chong');
    expect(draft.rules.map((r) => r.officialText)).toEqual(['Gred C Fizik', 'Lulus STPM', 'MUET Band 3']);
    // Copied groups come after the target's own, so they never merge into an "ATAU" with them.
    expect(draft.rules.map((r) => r.orGroup)).toEqual([2, 3, 4]);
  });

  it('copies every line when asked to', async () => {
    const repo = new MemoryRequirements([source], { cs: 'utem', se: 'utem' });
    await new CopyRequirementToProgrammes(repo).execute({ id: 'src', programIds: ['se'], adminId: 'chong', part: 'all' });
    expect(repo.saved[0]!.rules).toHaveLength(3);
  });

  it('skips programmes of other institutions, the source itself, and those with an open draft', async () => {
    const open = Requirement.draft('open', { programId: 'ds', entryRoute: 'stpm', versionNo: 1, preparedBy: 'aina', rules: [] });
    const repo = new MemoryRequirements([source, open], { cs: 'utem', ds: 'utem', law: 'um' });
    const out = await new CopyRequirementToProgrammes(repo).execute({ id: 'src', programIds: ['cs', 'ds', 'law', 'gone'], adminId: 'chong', part: 'general' });
    expect(out.created).toEqual([]);
    expect(out.skipped).toEqual([
      { programId: 'cs', reason: 'same_programme' },
      { programId: 'ds', reason: 'draft_exists' },
      { programId: 'law', reason: 'other_institution' },
      { programId: 'gone', reason: 'not_found' },
    ]);
    expect(repo.saved).toEqual([]);
  });
});
