'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { isLocale } from '../i18n/locale';
import { getAccessToken, getAccount } from '../supabase/server';
import { decideTranslation, suggestTranslation, type TextKind, type TranslationDecision } from './api';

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

const Suggest = z.object({ kind: z.enum(['programme_name', 'requirement', 'career', 'detail']), text: z.string().trim().min(1).max(3000), from: z.enum(['ms', 'en']) });

/**
 * The other language of one text in a form, BM to English or English to BM: the glossary and official job titles
 * first, then the model on this machine. `translated` is null when no safe translation came back.
 */
export async function suggestText(locale: string, kind: TextKind, text: string, from: 'ms' | 'en'): Promise<{ ok: boolean; translated: string | null }> {
  const parsed = Suggest.safeParse({ kind, text, from });
  if (!parsed.success) return { ok: false, translated: null };
  const t = await token(locale);
  try {
    // One line at a time: the model on this machine is slow, and a long note in one request runs into the gateway's limit.
    const lines: string[] = [];
    let asWritten = 0;
    for (const line of parsed.data.text.split('\n').map((x) => x.trim())) {
      const out = line ? (await suggestTranslation(t, { ...parsed.data, text: line })).translated : '';
      if (out === null) asWritten++;
      lines.push(out ?? line);
    }
    // As in the catalogue: a refused line stays as written; with more than a quarter refused, the whole text does.
    return { ok: true, translated: asWritten > lines.filter(Boolean).length / 4 ? null : lines.join('\n') };
  } catch {
    return { ok: false, translated: null };
  }
}
