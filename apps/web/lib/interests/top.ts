import type { InterestTest, RiasecType } from './api';

type Result = NonNullable<InterestTest['result']>;

/** Every type to show for a result, strongest first: the clear ones and those that share the next place, or the student's own choice when all six are the same (empty until they choose). */
export const topTypes = (r: Pick<Result, 'clear' | 'tied' | 'flat' | 'picks'>): RiasecType[] => (r.flat ? r.picks : [...r.clear, ...r.tied]);

/** The same for a small card or chip: when many types are tied behind clear ones, the clear ones alone. */
export function shortTypes(r: Pick<Result, 'clear' | 'tied' | 'flat' | 'picks'>): RiasecType[] {
  const top = topTypes(r);
  return top.length > 4 && r.clear.length ? r.clear : top;
}

/** "Penyiasat, Sosial dan Artistik". */
export const listNames = (names: string[], lang: string) => new Intl.ListFormat(lang === 'en' ? 'en-GB' : 'ms', { type: 'conjunction' }).format(names);
