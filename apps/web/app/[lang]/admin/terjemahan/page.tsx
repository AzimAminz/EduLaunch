import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ProposeTranslations, TranslationItem } from '@/components/admin/translations';
import { AdminHeading, AdminTabs, EmptyState, ListToolbar, LoadError, Pagination } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { listTranslations, type TranslationStatus } from '@/lib/admin/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

const STATUSES: TranslationStatus[] = ['pending', 'missing', 'approved', 'rejected'];
const ICON = { pending: 'clock', missing: 'alert', approved: 'check', rejected: 'x' } as const;
type Search = PageProps<'/[lang]/admin/terjemahan'>['searchParams'];

/** "Terjemahan": the English of every BM programme name and requirement sentence, to check, correct or approve. */
export default async function TranslationsPage({ params, searchParams }: PageProps<'/[lang]/admin/terjemahan'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <AdminHeading title={dict.admin.translations.title} intro={dict.admin.translations.intro} />
      <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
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
      <AdminTabs
        label={t.title}
        items={[
          { href: href({ status: undefined }), label: t.tabs.all, count: all, current: !status, icon: 'list' as const },
          ...STATUSES.map((s) => ({ href: href({ status: s }), label: t.tabs[s], count: data.counts[s], current: s === status, icon: ICON[s] })),
        ]}
      />
      {data.counts.missing > 0 && <ProposeTranslations locale={locale} t={t} />}
      <ListToolbar action={base} query={query} placeholder={t.search} keep={status ? [['status', status]] : []} />
      <p className="text-[13px] text-muted">{t.delay}</p>
      {data.items.length === 0 ? (
        <EmptyState text={t.empty} />
      ) : (
        <ul className="flex flex-col overflow-hidden rounded-[8px] border border-line bg-white">
          {data.items.map((row) => (
            <TranslationItem key={row.id} locale={locale} row={row} t={t} />
          ))}
        </ul>
      )}
      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} href={(page) => href({ page })} sizeHref={(saiz) => href({ saiz })} t={dict.admin.pagination} />
    </>
  );
}
