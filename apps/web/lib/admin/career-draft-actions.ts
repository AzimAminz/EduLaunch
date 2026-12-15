'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { isLocale } from '../i18n/locale';
import { getAccessToken, getAccount } from '../supabase/server';
import { AdminApiError, chooseCareers, prepareCareerDrafts } from './api';

export type PrepareResult = { ok: true; fields: number; proposed: number } | { ok: false; error: 'model' | 'generic' };

async function token(locale: string): Promise<string> {
  const account = await getAccount();
  const t = await getAccessToken();
  if (!account || !t || account.role !== 'admin') redirect(`/${isLocale(locale) ? locale : 'ms'}`);
  return t;
}

function refresh() {
  // Programme pages and the roadmap read careers from the cached reference data.
  updateTag('catalogue-reference');
  revalidatePath('/[lang]/admin/draf-kerjaya', 'page');
  revalidatePath('/[lang]/admin/data-belum-lengkap', 'page');
  revalidatePath('/[lang]/admin', 'page');
}

/** Runs the weekly search for careers now. */
export async function prepareDrafts(locale: string): Promise<PrepareResult> {
  const t = await token(locale);
  try {
    const r = await prepareCareerDrafts(t);
    refresh();
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, error: e instanceof AdminApiError && e.code === 'model_unavailable' ? 'model' : 'generic' };
  }
}

const Choice = z.object({ nec: z.string().regex(/^\d{4}$/), chosen: z.array(z.string().regex(/^\d{4}-\d{2}$/)).max(50) });

/** Saves the careers students see for one field, at once. */
export async function saveCareers(locale: string, input: { nec: string; chosen: string[] }): Promise<{ ok: boolean }> {
  const parsed = Choice.safeParse(input);
  if (!parsed.success) return { ok: false };
  const t = await token(locale);
  try {
    await chooseCareers(t, parsed.data.nec, parsed.data.chosen);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Keeps the nearest field's careers for every field given; each can still be changed later. */
export async function keepNearestForAll(locale: string, necs: string[]): Promise<{ ok: boolean }> {
  const parsed = z.array(Choice.shape.nec).max(200).safeParse(necs);
  if (!parsed.success) return { ok: false };
  const t = await token(locale);
  const results = await Promise.allSettled(parsed.data.map((nec) => chooseCareers(t, nec, [])));
  refresh();
  return { ok: results.every((r) => r.status === 'fulfilled') };
}
