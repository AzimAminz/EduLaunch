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

const Decision = z.discriminatedUnion('action', [z.object({ action: z.enum(['approve', 'reject', 'reset']) }), z.object({ action: z.literal('edit'), translated: z.string().trim().min(2).max(3000) })]);

/** An admin's correction of one text, from a page that shows it. */
export async function decideText(locale: string, id: string, decision: TranslationDecision): Promise<{ ok: boolean }> {
  const parsed = Decision.safeParse(decision);
  if (!parsed.success || !z.uuid().safeParse(id).success) return { ok: false };
  const t = await token(locale);
  try {
    await decideTranslation(t, id, parsed.data);
    updateTag('catalogue-translations');
    // The programme's page, its edit page and its requirements all show the text.
    revalidatePath('/[lang]/admin', 'layout');
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
