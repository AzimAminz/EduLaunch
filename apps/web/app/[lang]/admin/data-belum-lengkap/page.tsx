import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AdminIcon } from '@/components/admin/icons';
import { RereadRequirements } from '@/components/admin/reread-requirements';
import { AdminHeading, AdminTabs, EmptyState, LoadError, buttonClass } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { getDataGaps, type DataGapsAnswer } from '@/lib/admin/api';
import { GAP_TABS, fixHref, fixable, isGapTab, rowsFor, type GapTab } from '@/lib/admin/data-gaps';
import { withFrom } from '@/lib/admin/trail';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/**
 * "Data belum lengkap": published programmes missing something students need (an NEC field with careers, a published
 * requirement, a duration), each with a button to the page that fills it. Average merit is shown as information
 * only, because the official source does not publish it for every programme.
 */
export default async function DataGapsPage({ params, searchParams }: PageProps<'/[lang]/admin/data-belum-lengkap'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <DataGaps locale={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

async function DataGaps({ locale, dict, searchParams }: { locale: Locale; dict: Dictionary; searchParams: PageProps<'/[lang]/admin/data-belum-lengkap'>['searchParams'] }) {
  await requireRole(locale, 'admin');
  const sp = await searchParams;
  const tab: GapTab = isGapTab(sp.jenis) ? sp.jenis : 'semua';
  const t = dict.admin.dataGaps;
  let data: DataGapsAnswer;
  try {
    data = await getDataGaps((await getAccessToken())!);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const base = `/${locale}/admin`;
  const here = `${base}/data-belum-lengkap${tab === 'semua' ? '' : `?jenis=${tab}`}`;
  const rows = rowsFor(data.items, tab);
  const gap = GAP_TABS[tab];
  const toFix = rowsFor(data.items, 'semua').length;
  const tabs = (Object.keys(GAP_TABS) as GapTab[]).map((key) => ({
    href: `${base}/data-belum-lengkap${key === 'semua' ? '' : `?jenis=${key}`}`,
    label: t.tabs[key],
    count: key === 'semua' ? toFix : data.counts[GAP_TABS[key]!],
    current: key === tab,
    icon: key === 'merit' ? ('info' as const) : ('alert' as const),
  }));

  return (
    <>
      <AdminHeading title={t.title} intro={toFix ? format(t.intro, { count: toFix }) : t.introClear} />
      <AdminTabs items={tabs} label={t.title} />
      {(tab === 'semua' || tab === 'tiada-syarat') && <RereadRequirements locale={locale} t={t.reread} errors={dict.admin.errors} />}

      {gap && (
        <p className={`flex items-start gap-2 rounded-[8px] px-4 py-3 text-sm ${gap === 'no_merit' ? 'bg-blue' : 'bg-cream'}`}>
          <AdminIcon name="info" size={16} className="mt-0.5 shrink-0" />
          <span>{t.why[gap]}</span>
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState text={tab === 'semua' ? t.emptyAll : t.empty} />
      ) : (
        <ul className="flex flex-col overflow-hidden rounded-[8px] border border-line bg-white">
          {rows.map((r) => {
            const shown = gap ? [gap] : fixable(r.gaps);
            const first = shown.map((g) => fixHref(g, r.programmeId, base)).find(Boolean) ?? null;
            return (
              <li key={r.programmeId} className="flex flex-col gap-2 border-t border-line px-4 py-3 first:border-t-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="flex min-w-0 flex-col gap-1">
                  <Link href={withFrom(`${base}/program/${r.programmeId}`, here)} className="truncate text-sm font-semibold hover:underline">
                    {r.programmeName}
                  </Link>
                  <p className="truncate text-[13px] text-muted">
                    {r.institutionName ?? '—'}
                    {r.necCode && ` · NEC ${r.necCode}${r.necName ? ` ${r.necName}` : ''}`}
                  </p>
                  <ul className="flex flex-wrap gap-1.5">
                    {shown.map((g) => (
                      <li key={g} className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${g === 'no_merit' ? 'bg-blue' : 'bg-cream'}`}>
                        {t.gaps[g]}
                      </li>
                    ))}
                  </ul>
                </div>
                {first ? (
                  <Link href={withFrom(first, here)} className={`${buttonClass('secondary', 'sm')} shrink-0 self-start sm:self-center`}>
                    {t.fix}
                  </Link>
                ) : (
                  <span className="shrink-0 text-[13px] text-muted">{t.notInSource}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
