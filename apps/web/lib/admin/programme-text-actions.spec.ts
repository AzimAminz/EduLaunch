import { beforeEach, describe, expect, it, vi } from 'vitest';

const suggestTranslation = vi.hoisted(() => vi.fn());
vi.mock('./api', () => ({ suggestTranslation, decideTranslation: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('../supabase/server', () => ({ getAccount: async () => ({ role: 'admin' }), getAccessToken: async () => 'token' }));

const { suggestText } = await import('./programme-text-actions');
const note = 'Bidang:\nAwam\n\nMekanikal\nElektrik\nAgro';

describe('suggestText', () => {
  beforeEach(() => {
    suggestTranslation.mockReset().mockImplementation(async (_: string, b: { text: string }) => ({ translated: `en ${b.text}` }));
  });

  it('asks for a long note one line at a time, so no request runs into the time limit', async () => {
    expect(await suggestText('ms', 'detail', note, 'ms')).toEqual({ ok: true, translated: 'en Bidang:\nen Awam\n\nen Mekanikal\nen Elektrik\nen Agro' });
    expect(suggestTranslation.mock.calls.map((c) => c[1].text)).toEqual(['Bidang:', 'Awam', 'Mekanikal', 'Elektrik', 'Agro']);
  });

  it('keeps a refused line as written, but gives nothing when more than a quarter were refused', async () => {
    const refuse = (...no: string[]) => suggestTranslation.mockImplementation(async (_: string, b: { text: string }) => ({ translated: no.includes(b.text) ? null : `en ${b.text}` }));
    refuse('Agro');
    expect((await suggestText('ms', 'detail', note, 'ms')).translated).toMatch(/en Elektrik\nAgro$/);
    refuse('Agro', 'Awam');
    expect(await suggestText('ms', 'detail', note, 'ms')).toEqual({ ok: true, translated: null });
  });

  it('says it failed when the model does not answer', async () => {
    suggestTranslation.mockRejectedValue(new Error('model_unavailable'));
    expect(await suggestText('ms', 'detail', note, 'ms')).toEqual({ ok: false, translated: null });
    expect(suggestTranslation).toHaveBeenCalledTimes(1);
  });
});
