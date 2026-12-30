'use server';

import { revalidatePath } from 'next/cache';
import { studyField } from '@edulaunch/contracts';
import { z } from 'zod';
import { saveRoadmap } from '../profile/api';
import { getAccessToken } from '../supabase/server';
import { Qualifications } from './types';

const Choice = z.object({ field: z.string().refine((key) => studyField(key) !== null), route: z.enum(Qualifications), end: z.enum(Qualifications), career: z.string().trim().min(1).max(120).nullish() });

async function save(steps: Parameters<typeof saveRoadmap>[1]): Promise<{ ok: boolean }> {
  const token = await getAccessToken();
  if (!token) return { ok: false };
  try {
    await saveRoadmap(token, steps);
  } catch {
    return { ok: false };
  }
  revalidatePath('/[lang]/roadmap', 'page');
  return { ok: true };
}

/** Saves the field a student wants to study. The route and career of the field before it no longer apply. */
export async function chooseField(field: string): Promise<{ ok: boolean }> {
  if (!studyField(field)) return { ok: false };
  return save([{ type: 'field', label: field }]);
}

/** Saves the student's goal: a field of study, the first and the last
 * qualification of the path to it and, when they picked one, a career. The roadmap opens on it next time. */
export async function chooseGoal(input: { field: string; route: string; end: string; career?: string | null }): Promise<{ ok: boolean }> {
  const choice = Choice.safeParse(input);
  if (!choice.success) return { ok: false };
  const { route, end, field, career } = choice.data;
  return save([{ type: 'route', label: route }, ...(end === route ? [] : [{ type: 'route' as const, label: end }]), { type: 'field', label: field }, ...(career ? [{ type: 'career' as const, label: career }] : [])]);
}

export async function clearGoal(): Promise<{ ok: boolean }> {
  return save([]);
}
