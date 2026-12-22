'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { isLocale } from '../i18n/locale';
import { getAccessToken, getAccount } from '../supabase/server';
import { AdminApiError, startProspectusRun } from './api';

export type ProspectusState = { started?: number; error?: ProspectusError };
export type ProspectusError = 'file' | 'too_large' | 'source_url' | 'not_pdf' | 'no_text' | 'unchanged' | 'run_in_progress' | 'unreadable_pdf' | 'generic';

const MAX_BYTES = 20 * 1024 * 1024;
const KNOWN: ProspectusError[] = ['not_pdf', 'no_text', 'unchanged', 'run_in_progress', 'unreadable_pdf', 'too_large'];

/** Uploads a prospectus PDF for an institution; the content service reads it in the background. */
export async function uploadProspectus(_prev: ProspectusState, form: FormData): Promise<ProspectusState> {
  const locale = String(form.get('locale'));
  const account = await getAccount();
  const token = await getAccessToken();
  if (!account || !token || account.role !== 'admin') redirect(`/${isLocale(locale) ? locale : 'ms'}`);
  const institutionId = z.uuid().safeParse(form.get('institutionId'));
  const file = form.get('file');
  if (!institutionId.success || !(file instanceof File) || file.size === 0) return { error: 'file' };
  if (file.size > MAX_BYTES) return { error: 'too_large' };
  const source = String(form.get('sourceUrl') ?? '').trim();
  // The official page the PDF is published on is required, so every programme read from it can be checked.
  if (!/^https:\/\/[^\s]+$/.test(source)) return { error: 'source_url' };
  try {
    const data = Buffer.from(await file.arrayBuffer()).toString('base64');
    await startProspectusRun(token, { institutionId: institutionId.data, fileName: file.name || 'prospektus.pdf', sourceUrl: source || null, data });
  } catch (e) {
    const code = e instanceof AdminApiError ? (e.code as ProspectusError) : 'generic';
    return { error: KNOWN.includes(code) ? code : 'generic' };
  }
  revalidatePath('/[lang]/admin/institusi/[id]', 'page');
  return { started: Date.now() };
}
