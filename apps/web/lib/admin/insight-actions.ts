'use server';

import { revalidatePath } from 'next/cache';
import { getAccessToken, getAccount } from '../supabase/server';
import { refreshInsights } from './insights';

/** Works out again the recommendation lists that are out of date; the service goes on after this answers. */
export async function refreshLists(): Promise<{ ok: boolean }> {
  const [account, token] = await Promise.all([getAccount(), getAccessToken()]);
  if (!account || !token || account.role !== 'admin') return { ok: false };
  try {
    await refreshInsights(token);
    revalidatePath('/[lang]/admin/statistik', 'page');
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
