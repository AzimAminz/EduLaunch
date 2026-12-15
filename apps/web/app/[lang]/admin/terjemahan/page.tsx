import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ProposeTranslations, TranslationItem } from '@/components/admin/translations';
import { QualityTabs } from '@/components/admin/quality-tabs';
import { AdminHeading, EmptyState, Explain, FilterPills, ListToolbar, LoadError, Pagination } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { listTranslations, type TranslationStatus } from '@/lib/admin/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

const STATUSES: TranslationStatus[] = ['pending', 'missing', 'approved', 'rejected'];
const TONE = { pending: 'warn', missing: 'idle', approved: 'ok', rejected: 'bad' } as const;
type Search = PageProps<'/[lang]/admin/terjemahan'>['searchParams'];

/** "Terjemahan": the English of every BM programme name and requirement sentence, to check, correct or approve. */
export default async function TranslationsPage({ params, searchParams }: PageProps<'/[lang]/admin/terjemahan'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <AdminHeading title={dict.admin.nav.quality} />
      <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
        <QualityTabs locale={lang} dict={dict} current="translations" />
        <List locale={lang} dict={dict} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function List({ locale, dict, searchParams }: { locale: Locale; dict: Dictionary; searchParams: Search }) {
  await requireRole(locale, 'admin');
  const t = dict.admin.translations;
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === first(sp.status));
  const query = first(sp.q)?.trim().slice(0, 100) ?? '';
  const number = (v: string | string[] | undefined, fallback: number) => Math.max(1, Number.parseInt(first(v) ?? '', 10) || fallback);
  const size = Math.min(50, number(sp.saiz, 20));
  let data;
  try {
    data = await listTranslations((await getAccessToken())!, { status, query, page: number(sp.page, 1), pageSize: size });
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const base = `/${locale}/admin/terjemahan`;
  const href = (change: { status?: string; page?: number; saiz?: number }) => {
    const q = new URLSearchParams(Object.entries({ q: query, status, saiz: size === 20 ? '' : size, ...change }).flatMap(([k, v]) => (v ? [[k, String(v)]] : [])));
    return q.size ? `${base}?${q}` : base;
  };
  const all = STATUSES.reduce((n, s) => n + data.counts[s], 0);

  return (
    <>
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <FilterPills
          label={t.title}
          items={[
            { href: href({ status: undefined }), label: t.tabs.all, count: all, current: !status },
            ...STATUSES.map((s) => ({ href: href({ status: s }), label: t.tabs[s], count: data.counts[s], current: s === status, tone: TONE[s] })),
          ]}
        />
        {data.counts.missing > 0 && <ProposeTranslations locale={locale} t={t} />}
      </div>
      <ListToolbar action={base} query={query} placeholder={t.search} keep={status ? [['status', status]] : []} />
      {data.items.length === 0 ? (
        <EmptyState done={status === 'pending' || status === 'missing'} text={t.empty} />
      ) : (
        <ul className="overflow-hidden rounded-[14px] border border-line bg-white">
          {data.items.map((row) => (
            <TranslationItem key={row.id} locale={locale} row={row} t={t} />
          ))}
        </ul>
      )}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} href={(page) => href({ page })} sizeHref={(saiz) => href({ saiz })} t={dict.admin.pagination} />
      <Explain label={t.how}>
        {t.intro} {t.delay}
      </Explain>
    </>
  );
}
