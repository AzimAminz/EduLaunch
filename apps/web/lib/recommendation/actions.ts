'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isLocale } from '../i18n/locale';
import { getAccessToken } from '../supabase/server';
import { getWhatIf, refreshRecommendations } from './api';
import { standingOf, type Standing } from './standing';

/** "Kira semula": works the student's list out again now (new programmes, changed requirements). */
export async function recalculateRecommendations(form: FormData): Promise<void> {
  const locale = String(form.get('locale'));
  const lang = isLocale(locale) ? locale : 'ms';
  const token = await getAccessToken();
  if (!token) redirect(`/${lang}/log-masuk`);
  try {
    await refreshRecommendations(token);
  } catch {
    // The page shows the list it has; the student can try again.
  }
  revalidatePath(`/${lang}/cadangan`);
}

export type WhatIfResult = { status: Standing } | { error: true };

/** "What if I get B in Mathematics?": checks the programme again with the grades to try; nothing is saved. */
export async function tryGrades(programId: string, grades: Array<{ subjectId: string; grade: string }>): Promise<WhatIfResult> {
  const token = await getAccessToken();
  if (!token) return { error: true };
  try {
    const answer = await getWhatIf(token, programId, grades.slice(0, 30));
    return answer.state === 'checked' ? { status: standingOf(answer.status, answer.generalOnly) } : { error: true };
  } catch {
    return { error: true };
  }
}
