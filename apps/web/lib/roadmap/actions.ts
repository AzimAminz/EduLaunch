'use server';

import { revalidatePath } from 'next/cache';
import { studyField } from '@edulaunch/contracts';
import { z } from 'zod';
import { saveRoadmap } from '../profile/api';
import { getAccessToken } from '../supabase/server';
import { getNextProgrammes } from './api';
import { Qualifications } from './types';

const Pick = z.object({ step: z.enum(Qualifications), name: z.string().trim().min(1).max(200) });
const Choice = z.object({ field: z.string().refine((key) => studyField(key) !== null), route: z.enum(Qualifications), end: z.enum(Qualifications), picks: z.array(Pick).max(6).default([]), career: z.string().trim().min(1).max(120).nullish() });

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

/** Saves the student's goal: the qualifications of the path, each followed by the programme chosen there, the field of
 * study and, when they picked one, a career. The roadmap opens on it next time. `picks` are in the order of the path. */
export async function chooseGoal(input: { field: string; route: string; end: string; picks?: Array<{ step: string; name: string }>; career?: string | null }): Promise<{ ok: boolean }> {
  const choice = Choice.safeParse(input);
  if (!choice.success) return { ok: false };
  const { route, end, field, picks, career } = choice.data;
  const path = [...new Set([route, ...picks.map((p) => p.step), end])].flatMap((step) => {
    const pick = picks.find((p) => p.step === step);
    return [{ type: 'route' as const, label: step }, ...(pick ? [{ type: 'programme' as const, label: pick.name }] : [])];
  });
  return save([...path, { type: 'field', label: field }, ...(career ? [{ type: 'career' as const, label: career }] : [])]);
}

export async function clearGoal(): Promise<{ ok: boolean }> {
  return save([]);
}

const After = z.object({ field: z.string().refine((key) => studyField(key) !== null), from: z.enum(Qualifications), name: z.string().max(200).nullable(), to: z.enum(Qualifications) });
export interface NextProgrammes {
  close: string[];
  refused: string[];
  /** What they follow on from: the choice before, or what the student already studied. */
  after: string | null;
}

/** Which programmes follow on from the one just chosen; empty lists when it cannot be worked out. */
export async function findNextProgrammes(input: { field: string; from: string; name: string | null; to: string }): Promise<NextProgrammes> {
  const none = { close: [], refused: [], after: null };
  const after = After.safeParse(input);
  const token = await getAccessToken();
  if (!after.success || !token) return none;
  return getNextProgrammes(token, after.data).catch(() => none);
}
