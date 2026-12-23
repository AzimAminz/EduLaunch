import type { FormWords } from '@/components/admin/programme-form';
import { fieldName, getReferenceData } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import type { Locale } from '@/lib/i18n/locale';
import type { listNecFields } from './api';
import { necOptions } from './nec';

/** The programme form's words in one language: its labels, levels, routes and the names in its lists. */
export async function formWords(locale: Locale, nec: Awaited<ReturnType<typeof listNecFields>>, reference: Awaited<ReturnType<typeof getReferenceData>>): Promise<FormWords> {
  const dict = await getDictionary(locale);
  return {
    t: dict.admin,
    levels: dict.levels,
    noMatches: dict.directory.noMatches,
    routeNames: dict.requirements.routes,
    necFields: necOptions(nec, locale),
    fields: reference.fields.map((f) => ({ value: f.id, label: fieldName(f, locale) })).sort((a, b) => a.label.localeCompare(b.label, locale)),
  };
}
