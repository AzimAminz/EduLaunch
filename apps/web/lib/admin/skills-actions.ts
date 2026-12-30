'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { studyField } from '@edulaunch/contracts';
import { isLocale } from '../i18n/locale';
import { getAccessToken, getAccount } from '../supabase/server';
import { AdminApiError, placeCourse, relateCourse, startSkillsRun } from './api';

async function token(locale: string): Promise<string> {
  const account = await getAccount();
  const t = await getAccessToken();
  if (!account || !t || account.role !== 'admin') redirect(`/${isLocale(locale) ? locale : 'ms'}`);
  return t;
}

const refresh = () => revalidatePath('/[lang]/admin/kursus-kemahiran', 'page');

/** Reads JPK's list in the background; the page follows how far it is. */
export async function readSkillsList(locale: string): Promise<{ ok: boolean }> {
  const t = await token(locale);
  try {
    await startSkillsRun(t);
  } catch (e) {
    // Being read already is what was asked for.
    if (!(e instanceof AdminApiError && e.code === 'run_in_progress')) return { ok: false };
  }
  refresh();
  return { ok: true };
}

const Place = z.object({ name: z.string().min(1).max(300), field: z.string().refine((k) => studyField(k) !== null).nullable() });

/** The admin's field for a course; null when none of the fields fits. */
export async function placeSkillsCourse(locale: string, input: { name: string; field: string | null }): Promise<{ ok: boolean }> {
  const parsed = Place.safeParse(input);
  if (!parsed.success) return { ok: false };
  const t = await token(locale);
  try {
    await placeCourse(t, parsed.data.name, parsed.data.field);
  } catch {
    return { ok: false };
  }
  refresh();
  return { ok: true };
}

const Relate = z.object({ kind: z.enum(['programme', 'course']), name: z.string().min(1).max(300), fields: z.array(z.string().refine((k) => studyField(k) !== null)).max(8) });

/** The admin's list of the other fields it prepares for. */
export async function relateSkillsCourse(locale: string, input: { kind: 'programme' | 'course'; name: string; fields: string[] }): Promise<{ ok: boolean }> {
  const parsed = Relate.safeParse(input);
  if (!parsed.success) return { ok: false };
  const t = await token(locale);
  try {
    await relateCourse(t, parsed.data.kind, parsed.data.name, parsed.data.fields);
  } catch {
    return { ok: false };
  }
  refresh();
  return { ok: true };
}
