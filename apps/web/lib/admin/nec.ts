import { localNec } from '@/lib/catalogue/api';
import type { Locale } from '@/lib/i18n/locale';
import type { NecField } from './api';

/** NEC fields as dropdown options ("0712 · Kuasa Elektrik dan Tenaga"), searchable by code, local or official name. */
export const necOptions = (list: NecField[], locale: Locale) =>
  localNec(list, locale).map((n) => ({ value: n.code, label: `${n.code} · ${n.name}`, keywords: [n.code, n.name, n.official], fieldId: n.fieldId }));
