'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { isLocale } from '../i18n/locale';
import { getAccessToken } from '../supabase/server';
import { finishActivity, ProfileRequestError } from './api';

export type ActivityResult = { ok: true } | { ok: false; error: 'rating' | 'limit' | 'generic' };

const Input = z.object({ activityId: z.uuid(), rating: z.number().int().min(1).max(5), reflection: z.string().trim().max(500) });

/** Records a finished exploration activity for the signed-in student. */
export async function saveActivity(locale: string, input: { activityId: string; rating: number; reflection: string }): Promise<ActivityResult> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.some((i) => i.path[0] === 'rating') ? 'rating' : 'generic' };
  const token = await getAccessToken();
  if (!token) redirect(`/${isLocale(locale) ? locale : 'ms'}/log-masuk`);
  try {
    await finishActivity(token, parsed.data.activityId, { enjoymentRating: parsed.data.rating, reflection: parsed.data.reflection || null });
    revalidatePath('/[lang]/aktiviti', 'page');
    revalidatePath('/[lang]/cadangan', 'page');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof ProfileRequestError && e.code === 'too_many_activities' ? 'limit' : 'generic' };
  }
}
