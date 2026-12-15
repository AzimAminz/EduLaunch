'use server';

import { isLocale } from '../i18n/locale';
import { getAccessToken, getAccount } from '../supabase/server';
import { listAdminInstitutions, listProgrammes, type ReviewStatus } from './api';

export interface FindResult {
  institutions: Array<{ id: string; name: string; shortName: string | null }>;
  programmes: Array<{ id: string; name: string; institutionName: string | null; status: ReviewStatus }>;
}

const SHOWN = 6;

/** Programmes and institutions matching what the admin typed in the quick search. Nothing for anyone else. */
export async function findInCatalogue(locale: string, text: string): Promise<FindResult> {
  const none: FindResult = { institutions: [], programmes: [] };
  const query = text.trim().slice(0, 100);
  if (query.length < 2 || !isLocale(locale)) return none;
  const [account, token] = await Promise.all([getAccount(), getAccessToken()]);
  if (account?.role !== 'admin' || !token) return none;
  try {
    const [institutions, programmes] = await Promise.all([listAdminInstitutions(token), listProgrammes(token, { query, page: 1, pageSize: SHOWN })]);
    const needle = query.toLocaleLowerCase(locale);
    return {
      institutions: institutions
        .filter((i) => [i.name, i.shortName].some((x) => x?.toLocaleLowerCase(locale).includes(needle)))
        .slice(0, 4)
        .map(({ id, name, shortName }) => ({ id, name, shortName })),
      programmes: programmes.items.map(({ id, name, institutionName, status }) => ({ id, name, institutionName, status })),
    };
  } catch {
    return none;
  }
}
