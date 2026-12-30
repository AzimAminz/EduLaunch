/** A text with its known wording in the other language: an official pair (MASCO job titles) or a translation in use. */
export interface Pair {
  ms: string;
  en: string;
}

const words = (text: string) => new Set(text.toLowerCase().split(/[^\p{L}\d]+/u).filter((w) => w.length > 2));

/**
 * The known pairs most like a text, best last (nearest the question), so the model words it the same way. This is
 * how it learns from official titles and from what admins corrected: by example on every request, without training.
 */
export function nearestPairs(text: string, from: 'ms' | 'en', pairs: readonly Pair[], most = 4): Pair[] {
  const wanted = words(text);
  if (!wanted.size) return [];
  return pairs
    .map((pair) => {
      const own = words(pair[from]);
      const shared = [...wanted].filter((w) => own.has(w)).length;
      return { pair, score: shared / (wanted.size + own.size - shared || 1) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
    .map((x) => x.pair)
    .reverse();
}

/**
 * Pairs of several lines, as pairs of single lines. The model reads one line at a time, so whole notes as examples
 * only make it slow (thousands of words to read before each line). Lines that do not match up are left out.
 */
export function byLine(pairs: readonly Pair[]): Pair[] {
  return pairs.flatMap((pair) => {
    const [ms, en] = [pair.ms.split('\n'), pair.en.split('\n')];
    if (ms.length === 1 && en.length === 1) return [pair];
    if (ms.length !== en.length) return [];
    return ms.map((line, i) => ({ ms: line.trim(), en: en[i]!.trim() })).filter((x) => x.ms && x.en && x.ms !== x.en);
  });
}
