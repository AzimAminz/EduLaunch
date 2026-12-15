import { getDataGaps } from '@/lib/admin/api';
import { rowsFor } from '@/lib/admin/data-gaps';
import { qualityCounts } from '@/lib/admin/overview';
import type { Dictionary, Locale } from '@/lib/i18n/locale';
import { getAccessToken } from '@/lib/supabase/server';
import { AdminTabs } from './ui';

/** "Kualiti data": missing data, careers and translations are three tabs of one place, each with what it still asks for. */
export async function QualityTabs({ locale, dict, current }: { locale: Locale; dict: Dictionary; current: 'gaps' | 'careers' | 'translations' }) {
  const token = (await getAccessToken())!;
  const n = dict.admin.nav;
  const [counts, gaps] = await Promise.all([qualityCounts(token), getDataGaps(token).catch(() => null)]);
  const base = `/${locale}/admin`;
  const tab = (key: typeof current, path: string, label: string, icon: 'alert' | 'briefcase' | 'languages', count: number | null | undefined) => ({ href: `${base}/${path}`, label, icon, current: current === key, count: count ?? undefined, alert: true });
  return (
    <AdminTabs
      label={n.quality}
      items={[
        tab('gaps', 'data-belum-lengkap', n.dataGaps, 'alert', gaps && rowsFor(gaps.items, 'semua').length),
        tab('careers', 'draf-kerjaya', n.careerDrafts, 'briefcase', counts.careers),
        tab('translations', 'terjemahan', n.translations, 'languages', counts.translations),
      ]}
    />
  );
}
