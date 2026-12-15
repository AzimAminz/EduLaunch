'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { isLocale } from '../i18n/locale';
import { getAccessToken, getAccount } from '../supabase/server';
import { AdminApiError, decideTranslation, proposeTranslations, type TranslationDecision } from './api';

async function token(locale: string): Promise<string> {
  const account = await getAccount();
  const t = await getAccessToken();
  if (!account || !t || account.role !== 'admin') redirect(`/${isLocale(locale) ? locale : 'ms'}`);
  return t;
}

function refresh() {
  updateTag('catalogue-translations');
  revalidatePath('/[lang]/admin/terjemahan', 'page');
}

export type ProposeResult = { ok: true; read: number; proposed: number; left: number } | { ok: false; error: 'model' | 'generic' };

/** Asks the local model for English for the next few texts the glossary could not read. */
export async function propose(locale: string): Promise<ProposeResult> {
  const t = await token(locale);
  try {
    const r = await proposeTranslations(t);
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, error: e instanceof AdminApiError && e.code === 'model_unavailable' ? 'model' : 'generic' };
  } finally {
    refresh();
  }
}

const Decision = z.discriminatedUnion('action', [z.object({ action: z.enum(['approve', 'reject', 'reset']) }), z.object({ action: z.literal('edit'), english: z.string().trim().min(2).max(3000) })]);

export async function decide(locale: string, id: string, decision: TranslationDecision): Promise<{ ok: boolean }> {
  const parsed = Decision.safeParse(decision);
  if (!parsed.success || !z.uuid().safeParse(id).success) return { ok: false };
  const t = await token(locale);
  try {
    await decideTranslation(t, id, parsed.data);
    refresh();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
