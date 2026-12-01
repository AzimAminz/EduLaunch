import { describe, expect, it } from 'vitest';
import { completeness, type FoundInput, type ProgrammeInput, type VersionInput } from './completeness';

const programme = (id: string, code: string | null, entryRoutes = ['stpm']): ProgrammeInput => ({ id, programCode: code, name: `Program ${id}`, status: 'published', entryRoutes });
const found = (code: string, categories: Array<[string, string, string]>): FoundInput => ({
  code,
  categories: categories.map(([jenprog, category, route]) => ({ jenprog, category, route, generalRequirements: `Syarat Am ${route}` })),
});
const version = (programId: string, over: Partial<VersionInput> = {}): VersionInput => ({ id: `${programId}-v`, programId, entryRoute: 'stpm', sourceCategory: 'stpm:S', versionNo: 1, status: 'published', hasSpecial: true, ...over });

describe('catalogue data completeness', () => {
  it('counts a slot with nothing written as missing', () => {
    const r = completeness([programme('a', 'UC1')], [found('UC1', [['stpm', 'S', 'stpm']])], [{ code: 'UC1', category: 'S', status: 'done', text: '• Gred B Matematik' }], []);
    expect(r.states.missing).toBe(1);
    expect(r.slots[0]).toMatchObject({ state: 'missing', special: 'done', issues: ['missing'] });
  });

  it('flags Syarat Khas that failed or was never read', () => {
    const r = completeness(
      [programme('a', 'UC1'), programme('b', 'UC2')],
      [found('UC1', [['stpm', 'S', 'stpm']]), found('UC2', [['stpm', 'S', 'stpm']])],
      [{ code: 'UC1', category: 'S', status: 'failed', text: null }],
      [version('a'), version('b')],
    );
    expect(r.issues).toMatchObject({ special_failed: 1, special_unread: 1 });
  });

  it('flags a requirement published with Syarat Am only when ePanduan has Syarat Khas for it', () => {
    const special = [{ code: 'UC1', category: 'S', status: 'done' as const, text: '• Gred B Matematik' }];
    const r = completeness([programme('a', 'UC1')], [found('UC1', [['stpm', 'S', 'stpm']])], special, [version('a', { hasSpecial: false })]);
    expect(r.slots[0]).toMatchObject({ state: 'published', issues: ['without_special'], publishedId: 'a-v' });
    // Already being redone: not flagged again.
    const withDraft = completeness([programme('a', 'UC1')], [found('UC1', [['stpm', 'S', 'stpm']])], special, [version('a', { hasSpecial: false }), version('a', { id: 'd', versionNo: 2, status: 'draft' })]);
    expect(withDraft.issues.without_special).toBe(0);
    // No Syarat Khas text on ePanduan: nothing is missing.
    const empty = completeness([programme('a', 'UC1')], [found('UC1', [['stpm', 'S', 'stpm']])], [{ ...special[0]!, text: null }], [version('a', { hasSpecial: false })]);
    expect(empty.issues.without_special).toBe(0);
  });

  it('keeps to the routes the programme accepts, and counts programmes without an ePanduan reading', () => {
    const r = completeness(
      [programme('a', 'UC1', ['stpm']), programme('b', null)],
      [found('UC1', [['stpm', 'S', 'stpm'], ['spm', 'A', 'spm']])],
      [],
      [version('a')],
    );
    expect(r.slots.map((s) => s.route)).toEqual(['stpm']);
    expect(r.withoutEpanduan).toBe(1);
    expect(r.states.published).toBe(1);
  });
});
