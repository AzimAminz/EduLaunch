import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AdminIcon } from '@/components/admin/icons';
import { RereadRequirements } from '@/components/admin/reread-requirements';
import { QualityTabs } from '@/components/admin/quality-tabs';
import { AdminHeading, Callout, Chip, EmptyState, LoadError, RowLink, TONE_SOFT, buttonClass, focusRing, listStyle, type Tone } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { getDataGaps, type DataGapsAnswer } from '@/lib/admin/api';
import { GAP_TABS, fixHref, fixable, isGapTab, rowsFor, type GapTab } from '@/lib/admin/data-gaps';
import { withFrom } from '@/lib/admin/trail';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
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
  const tile = (key: GapTab) => {
    const count = key === 'semua' ? toFix : data.counts[GAP_TABS[key]!];
    return { key, count, href: `${base}/data-belum-lengkap${key === 'semua' ? '' : `?jenis=${key}`}`, label: t.tabs[key], current: key === tab, tone: (key === 'merit' ? 'info' : count ? 'warn' : 'ok') as Tone };
  };

  return (
    <>
      <AdminHeading title={dict.admin.nav.quality} />
      <QualityTabs locale={locale} dict={dict} current="gaps" />
      {/* Each kind of gap is a tile that filters the list: green when there is nothing left. */}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {(Object.keys(GAP_TABS) as GapTab[]).map(tile).map((x) => (
          <li key={x.key}>
            <Link
              href={x.href}
              aria-current={x.current ? 'true' : undefined}
              className={`flex h-full items-center gap-3 rounded-[14px] border bg-white px-3.5 py-3 transition-colors duration-150 hover:border-navy/30 ${focusRing} ${x.current ? 'border-navy ring-1 ring-navy' : 'border-line'}`}
            >
              <span className={`flex h-9 min-w-9 items-center justify-center rounded-[10px] px-1.5 text-[15px] font-bold tabular-nums ${TONE_SOFT[x.tone]}`}>{x.count === 0 ? <AdminIcon name="check" size={17} /> : x.count}</span>
              <span className="min-w-0 text-[13px] font-semibold leading-snug">{x.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      {gap && <Callout tone={gap === 'no_merit' ? 'info' : 'warn'}>{t.why[gap]}</Callout>}

      {rows.length === 0 ? (
        <EmptyState done text={tab === 'semua' ? t.emptyAll : t.empty} />
      ) : (
        <ul className={listStyle.shell}>
          {rows.map((r) => {
            const shown = gap ? [gap] : fixable(r.gaps);
            const first = shown.map((g) => fixHref(g, r.programmeId, base)).find(Boolean) ?? null;
            return (
              <li key={r.programmeId} className="group/row relative flex items-center gap-3 border-t border-[#edf0f5] px-4 py-3 transition-colors duration-150 first:border-t-0 hover:bg-[#f7f9fd]">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="truncate text-sm">
                    <RowLink href={withFrom(`${base}/program/${r.programmeId}`, here)}>{r.programmeName}</RowLink>
                  </p>
                  <p className="truncate text-[13px] text-muted">
                    {r.institutionName ?? '—'}
                    {r.necCode && ` · NEC ${r.necCode}${r.necName ? ` ${r.necName}` : ''}`}
                  </p>
                  {!gap && (
                    <ul className="flex flex-wrap gap-1.5">
                      {shown.map((g) => (
                        <li key={g}>
                          <Chip tone="warn">{t.gaps[g]}</Chip>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {first && (
                  <Link href={withFrom(first, here)} className={`${buttonClass('secondary', 'sm')} relative z-10 shrink-0`}>
                    {t.fix}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {(tab === 'semua' || tab === 'tiada-syarat') && <RereadRequirements locale={locale} t={t.reread} errors={dict.admin.errors} />}
    </>
  );
}
