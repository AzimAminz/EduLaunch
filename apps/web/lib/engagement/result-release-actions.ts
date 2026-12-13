'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { EngagementError, createResultRelease, deleteResultRelease } from './api';
import { getAccessToken } from '../supabase/server';

export interface ResultReleaseState {
  savedAt?: number;
  error?: 'invalid' | 'source_url' | 'exam_year' | 'release_date' | 'duplicate' | 'already_sent' | 'generic';
}

const Body = z.object({
  exam: z.enum(['spm', 'stpm', 'matriculation']),
  examYear: z.coerce.number().int(),
  releaseDate: z.iso.date(),
  sourceUrl: z.string().trim().min(1).max(500),
});

const PAGE = '/[lang]/admin/pengumuman-keputusan';

/** An admin records an official result-release date with its source; on that date the students are told. */
export async function announceResults(_prev: ResultReleaseState, form: FormData): Promise<ResultReleaseState> {
  const parsed = Body.safeParse({ exam: form.get('exam'), examYear: form.get('examYear'), releaseDate: form.get('releaseDate'), sourceUrl: form.get('sourceUrl') ?? '' });
  if (!parsed.success) return { error: 'invalid' };
  const token = await getAccessToken();
  if (!token) return { error: 'generic' };
  try {
    await createResultRelease(token, parsed.data);
  } catch (e) {
    const code = e instanceof EngagementError ? e.code : undefined;
    const known = { invalid_source_url: 'source_url', invalid_exam_year: 'exam_year', invalid_release_date: 'release_date', duplicate: 'duplicate', invalid_input: 'invalid' } as const;
    return { error: (code && known[code as keyof typeof known]) || 'generic' };
  }
  revalidatePath(PAGE, 'page');
  return { savedAt: Date.now() };
}

/** Removes an announcement that has not been sent yet (for a wrong date). */
export async function removeResultRelease(_prev: ResultReleaseState, form: FormData): Promise<ResultReleaseState> {
  const id = z.uuid().safeParse(form.get('id'));
  const token = await getAccessToken();
  if (!id.success || !token) return { error: 'generic' };
  try {
    await deleteResultRelease(token, id.data);
  } catch (e) {
    return { error: e instanceof EngagementError && e.code === 'already_sent' ? 'already_sent' : 'generic' };
  }
  revalidatePath(PAGE, 'page');
  return { savedAt: Date.now() };
}
