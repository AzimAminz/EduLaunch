import 'server-only';
import { z } from 'zod';
import { Roadmap, type OtherQualification } from './types';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://127.0.0.1:4000';

/** The signed-in student's roadmap to a field of study (the best fit when none is named). */
export async function getPersonalRoadmap(token: string, { field, as }: { field?: string | null; as?: OtherQualification | null } = {}): Promise<Roadmap> {
  const query = new URLSearchParams({ ...(field ? { field } : {}), ...(as ? { as } : {}) });
  const res = await fetch(`${GATEWAY_URL}/api/recommendation/me/roadmap${query.size ? `?${query}` : ''}`, {
    headers: { accept: 'application/json', authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Roadmap request failed (${res.status})`);
  return Roadmap.parse(await res.json());
}

/** Programmes that follow on from an earlier choice, and those that do not take its holders. */
export async function getNextProgrammes(token: string, { field, from, name, to }: { field: string; from: string; name: string | null; to: string }) {
  const query = new URLSearchParams({ field, from, to, ...(name ? { name } : {}) });
  const res = await fetch(`${GATEWAY_URL}/api/recommendation/me/roadmap/next?${query}`, { headers: { accept: 'application/json', authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!res.ok) throw new Error(`Next programmes request failed (${res.status})`);
  return z.object({ close: z.array(z.string()), refused: z.array(z.string()), after: z.string().nullable() }).parse(await res.json());
}
