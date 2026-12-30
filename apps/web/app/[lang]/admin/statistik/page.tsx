import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { FilterSelect } from '@/components/admin/filter-select';
import { AdminIcon } from '@/components/admin/icons';
import { Questions } from '@/components/admin/insights/questions';
import { RefreshLists } from '@/components/admin/insights/refresh-lists';
import { AdminHeading, Explain, FilterPills, IconText, LoadError, buttonClass, focusRing } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { Ranges, ShownGroups, apiQuery, readFilters, withFilters, type InsightFilters, type RawParams } from '@/lib/admin/insight-params';
import { getInsights } from '@/lib/admin/insights';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/**
 * What students across Malaysia like, qualify for and need, as one page of questions, each answered by a sentence and
 * a chart. Shares only: no student, and no group of fewer than five, is ever shown.
 */
export default async function InsightsPage({ params, searchParams }: PageProps<'/[lang]/admin/statistik'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <InsightsView locale={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

async function InsightsView({ locale, dict, searchParams }: { locale: Locale; dict: Dictionary; searchParams: Promise<RawParams> }) {
  await requireRole(locale, 'admin');
  const t = dict.admin.insights;
  const filters = readFilters(await searchParams);
  const path = `/${locale}/admin/statistik`;
  const href = (change: InsightFilters) => withFilters(path, { ...filters, ...change });
  let data;
  try {
    data = await getInsights((await getAccessToken())!, apiQuery(filters, new Date().getTime()));
  } catch {
    return <LoadError text={t.unavailable} />;
  }
  return (
    <>
      <AdminHeading
        title={t.title}
        intro={data.students ? format(t.intro, { count: data.students, place: filters.negeri ?? t.country }) : t.introNone}
        actions={
          // A file, not a page: a plain link, so nothing is fetched before it is pressed.
          <a href={withFilters(`${path}/eksport`, filters)} download className={buttonClass('secondary')}>
            <IconText icon="download">{t.export}</IconText>
          </a>
        }
      />
      <section aria-label={t.filters.label} className="flex flex-col gap-2.5">
        <FilterPills label={t.filters.group} items={[undefined, ...ShownGroups].map((g) => ({ label: t.groups[g ?? 'all'], current: filters.kumpulan === g, href: href({ kumpulan: g }) }))} />
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            label={t.filters.range}
            value={filters.julat ?? ''}
            options={[{ value: '', label: t.filters.allTime, href: href({ julat: undefined }) }, ...Ranges.map((r) => ({ value: r, label: t.filters[r], href: href({ julat: r }) }))]}
          />
          {filters.negeri && (
            <Link href={href({ negeri: undefined })} aria-label={format(t.filters.remove, { label: filters.negeri })} className={`inline-flex h-11 items-center gap-1.5 rounded-[10px] bg-info-soft px-3 text-sm font-semibold text-info-ink hover:brightness-95 lg:h-10 ${focusRing}`}>
              {filters.negeri}
              <AdminIcon name="x" size={14} />
            </Link>
          )}
        </div>
      </section>
      <RefreshLists due={data.due} running={data.refreshing} t={t.lists} />
      <Questions data={data} locale={locale} dict={dict} filters={filters} path={path} />
      <Explain label={t.limits.title}>{t.limits.body}</Explain>
    </>
  );
}
