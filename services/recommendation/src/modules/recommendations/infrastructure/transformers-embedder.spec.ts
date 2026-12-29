import { describe, expect, it, vi } from 'vitest';
import { TransformersEmbedder } from './transformers-embedder.js';

/** A stand-in for the model: a text's vector is its length, and it notes the texts it was given. */
function setUp() {
  const seen: string[][] = [];
  const pipe = vi.fn(async (texts: string[]) => {
    seen.push(texts);
    await new Promise((r) => setTimeout(r, 1));
    return { tolist: () => texts.map((t) => [t.length]) };
  });
  const embedder = new TransformersEmbedder({ enabled: true, modelsDir: '.', model: 'none' });
  Object.assign(embedder, { loading: Promise.resolve(pipe) });
  return { embedder, seen };
}
const names = Array.from({ length: 50 }, (_, i) => 'x'.repeat(50 - i));

describe('the text model', () => {
  it('works through many names a few at a time and answers in the order asked', async () => {
    const { embedder, seen } = setUp();
    const scores = await embedder.similarity('a', names);
    expect(Math.max(...seen.map((b) => b.length))).toBeLessThanOrEqual(16);
    expect(scores).toEqual(names.map((n) => `passage: ${n}`.length * 'query: a'.length));
  });

  it('works out a name once for students who come together', async () => {
    const { embedder, seen } = setUp();
    await Promise.all([embedder.similarity('a', names), embedder.similarity('b', names)]);
    const texts = seen.flat();
    expect(texts).toHaveLength(new Set(texts).size);
  });

  it('goes on after one request fails', async () => {
    const { embedder } = setUp();
    const pipe = vi.fn().mockRejectedValueOnce(new Error('out of memory')).mockImplementation(async (t: string[]) => ({ tolist: () => t.map(() => [1]) }));
    Object.assign(embedder, { loading: Promise.resolve(pipe) });
    await expect(embedder.similarity('a', ['b'])).rejects.toThrow('out of memory');
    expect(await embedder.similarity('a', ['b'])).toEqual([1]);
  });
});
