'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCareers, getProgramme } from '../catalogue/api';
import { getAccessToken } from '../supabase/server';
import { getRoadmap, saveRoadmap } from '../profile/api';
import { routeOfLevel } from './paths';
import { programmeCareerNodes, type TreeNode } from './tree';

/** Careers under one programme on the roadmap tree, fetched when the student opens it. */
export async function loadProgrammeCareers(programId: string, lang: string): Promise<TreeNode[]> {
  const id = z.uuid().safeParse(programId);
  if (!id.success) return [];
  const token = await getAccessToken();
  if (!token) return [];
  try {
    const [programme, plan] = await Promise.all([getProgramme(id.data), getRoadmap(token).catch(() => null)]);
    const nec = programme.details.necCode ?? programme.necCode;
    const careers = nec ? await getCareers(nec).catch(() => null) : null;
    const planCareer = plan?.steps.some((s) => s.programId === programme.id) ? (plan.steps.find((s) => s.type === 'career')?.label ?? null) : null;
    return programmeCareerNodes({ programId: programme.id, studyLevel: programme.studyLevel, careers: programme.details.careers, nec }, careers && careers.match !== 'none' ? careers.groups : [], lang, planCareer);
  } catch {
    return [];
  }
}

const Choice = z.object({
  programId: z.uuid().nullable(),
  career: z.string().max(200).nullable(),
  /** The NEC field a MASCO career came from, for "work now" after a diploma (no programme). */
  nec: z.string().regex(/^\d{4}$/).nullable(),
});

/** Whether a career title is one we hold for this field: a MASCO unit group or one of its occupations. */
async function inMasco(nec: string | null, career: string) {
  if (!nec) return false;
  const answer = await getCareers(nec).catch(() => null);
  return Boolean(answer?.groups.some((g) => g.title === career || g.occupations.some((o) => o.title === career)));
}

/**
 * Saves the student's choice from the roadmap tree: a target programme (with its route), a career under it, or a
 * career alone under "work now". Names are read again from the catalogue, so only real programmes and careers are saved.
 */
export async function choosePlan(input: { programId: string | null; career: string | null; nec: string | null }): Promise<{ ok: boolean }> {
  const choice = Choice.safeParse(input);
  if (!choice.success) return { ok: false };
  const token = await getAccessToken();
  if (!token) return { ok: false };
  const { programId, career, nec } = choice.data;
  try {
    if (programId) {
      const programme = await getProgramme(programId);
      const field = programme.details.necCode ?? programme.necCode;
      const careerOk = career !== null && (programme.details.careers.includes(career) || (await inMasco(field, career)));
      const route = routeOfLevel(programme.studyLevel);
      await saveRoadmap(token, [
        ...(route ? [{ type: 'route' as const, label: route }] : []),
        { type: 'programme' as const, programId: programme.id, label: programme.name },
        ...(careerOk && career ? [{ type: 'career' as const, label: career }] : []),
      ]);
    } else {
      if (!career || !(await inMasco(nec, career))) return { ok: false };
      await saveRoadmap(token, [{ type: 'career' as const, label: career }]);
    }
  } catch {
    return { ok: false };
  }
  revalidatePath('/[lang]/roadmap', 'page');
  return { ok: true };
}

export async function clearPlan(): Promise<{ ok: boolean }> {
  const token = await getAccessToken();
  if (!token) return { ok: false };
  try {
    await saveRoadmap(token, []);
  } catch {
    return { ok: false };
  }
  revalidatePath('/[lang]/roadmap', 'page');
  return { ok: true };
}
