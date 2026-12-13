'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { isLocale } from '../i18n/locale';
import { getAccessToken, getAccount } from '../supabase/server';
import { AdminApiError, decideCareerDraft, prepareCareerDrafts, type CareerDraftStatus } from './api';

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
}

/** Runs the text model over every NEC field with no careers. */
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

const Decision = z.object({ nec: z.string().regex(/^\d{4}$/), occupation: z.string().regex(/^\d{4}-\d{2}$/), status: z.enum(['approved', 'rejected', 'pending']) });

/** Approves, rejects or reopens one proposed career. Approved careers show to students at once. */
export async function decideDraft(locale: string, input: { nec: string; occupation: string; status: CareerDraftStatus }): Promise<{ ok: boolean }> {
  const parsed = Decision.safeParse(input);
  if (!parsed.success) return { ok: false };
  const t = await token(locale);
  try {
    await decideCareerDraft(t, parsed.data.nec, parsed.data.occupation, parsed.data.status);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
