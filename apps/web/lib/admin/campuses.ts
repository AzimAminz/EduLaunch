import { MalaysianStates } from '@edulaunch/contracts';

/** "Wilayah Persekutuan Kuala Lumpur" and "W.P. Kuala Lumpur" are the same state as "WP Kuala Lumpur". */
const ALIASES: Record<string, string> = Object.fromEntries(
  MalaysianStates.flatMap((s) => {
    const key = (x: string) => x.toLowerCase().replace(/[^a-z]/g, '');
    return s.startsWith('WP ') ? [[key(s), s], [key(`Wilayah Persekutuan ${s.slice(3)}`), s], [key(s.slice(3)), s]] : [[key(s), s]];
  }),
);

/** A campus as the official source writes it, tidied ("Universiti Malaya , WP KL" loses the space before the comma). */
export const tidyCampus = (campus: string) => campus.replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();

/** The state a campus is in: the part after its last comma, when that names a Malaysian state. */
export function campusState(campus: string): string | null {
  const last = tidyCampus(campus).split(',').at(-1)?.trim() ?? '';
  return ALIASES[last.toLowerCase().replace(/[^a-z]/g, '')] ?? null;
}

/**
 * Where an institution is, from its programmes' campuses: one campus is named ("Kampus Induk, Melaka"); several are
 * counted with their states. Without campus data, the state an admin entered (the main campus) is used.
 */
export function campusSummary(campuses: readonly string[], enteredState: string | null) {
  const list = [...new Set(campuses.map(tidyCampus).filter(Boolean))];
  const states = [...new Set(list.map(campusState).filter((s): s is string => !!s))];
  return { list, states, single: list.length === 1 ? list[0]! : null, fallback: list.length === 0 ? enteredState : null };
}

/** One short phrase for a heading or card: the state, or "3 kampus · 2 negeri" (from `countText`, with {campuses} and {states}). */
export function placeOf(row: { campuses: readonly string[]; state: string | null }, countText: string): string | null {
  const c = campusSummary(row.campuses, row.state);
  if (c.fallback) return c.fallback;
  if (c.list.length <= 1 || c.states.length <= 1) return c.states[0] ?? c.single;
  return countText.replace('{campuses}', String(c.list.length)).replace('{states}', String(c.states.length));
}
