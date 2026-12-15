'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { isLocale } from '../i18n/locale';
import { getAccessToken, getAccount } from '../supabase/server';
import { decideTranslation, type TranslationDecision } from './api';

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

const Decision = z.discriminatedUnion('action', [z.object({ action: z.enum(['approve', 'reject', 'reset']) }), z.object({ action: z.literal('edit'), translated: z.string().trim().min(2).max(3000) })]);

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
