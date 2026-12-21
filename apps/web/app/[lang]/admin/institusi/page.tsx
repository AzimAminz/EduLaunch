import Link from 'next/link';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { InstitutionForm } from '@/components/admin/institution-form';
import { AdminIcon } from '@/components/admin/icons';
import { StackBar } from '@/components/admin/charts';
import { FilterSelect } from '@/components/admin/filter-select';
import { AdminHeading, Card, EmptyState, IconText, ListToolbar, LoadError, Monogram, Pagination, RowLink, buttonClass } from '@/components/admin/ui';
import { withFrom } from '@/lib/admin/trail';
import { getDataGaps, listAdminInstitutions, type AdminInstitution } from '@/lib/admin/api';
import { gapsByInstitution } from '@/lib/admin/data-gaps';
import { listParamEntries, pageOf, readListParams, type ListParams } from '@/lib/admin/list-params';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

type Search = Promise<Record<string, string | string[] | undefined>>;
const SORTS = ['name', 'programmes', 'state'] as const;
type Sort = (typeof SORTS)[number];
const DEFAULT_SIZE = 12;

/** Institutions: reference data that admins add and correct directly (no review step). */
export default async function InstitutionsPage({ params, searchParams }: PageProps<'/[lang]/admin/institusi'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <Institutions locale={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The list is short (tens of institutions), so it is searched, sorted and paged here rather than by the service. */
function sortInstitutions(rows: AdminInstitution[], { sort, direction }: ListParams<Sort>, locale: Locale): AdminInstitution[] {
  const byName = (a: AdminInstitution, b: AdminInstitution) => a.name.localeCompare(b.name, locale);
  const compare: Record<Sort, (a: AdminInstitution, b: AdminInstitution) => number> = {
    name: byName,
    programmes: (a, b) => a.programmes - b.programmes || byName(a, b),
    state: (a, b) => (a.state ?? '').localeCompare(b.state ?? '', locale) || byName(a, b),
  };
  const sorted = [...rows].sort(compare[sort]);
  return direction === 'desc' ? sorted.reverse() : sorted;
}

async function Institutions({ locale, dict, searchParams }: { locale: Locale; dict: Dictionary; searchParams: Search }) {
  await requireRole(locale, 'admin');
  const t = dict.admin;
  const i = t.institutions;
  const sp = await searchParams;
  const query = first(sp.q)?.trim().slice(0, 100) ?? '';
  const list = readListParams<Sort>(sp, SORTS, 'name', DEFAULT_SIZE);
  const base = `/${locale}/admin/institusi`;

  let rows, gaps;
  try {
    const token = (await getAccessToken())!;
    // Missing data is a hint on each card; the list still shows when it cannot be read.
    [rows, gaps] = await Promise.all([listAdminInstitutions(token), getDataGaps(token).then((g) => gapsByInstitution(g.items)).catch(() => null)]);
  } catch {
    return <LoadError text={t.errors.generic} />;
  }
  const needle = query.toLocaleLowerCase(locale);
  const found = needle ? rows.filter((r) => [r.name, r.shortName, r.state].some((x) => x?.toLocaleLowerCase(locale).includes(needle))) : rows;
  const shown = pageOf(sortInstitutions(found, list, locale), list.page, list.pageSize);

  const href = (next: ListParams<Sort>, extra: Array<[string, string]> = []) => {
    const qs = new URLSearchParams([...(query ? [['q', query] as [string, string]] : []), ...listParamEntries(next, 'name', DEFAULT_SIZE), ...extra]).toString();
    return qs ? `${base}?${qs}` : base;
  };
  const here = href(list);
  const adding = first(sp.tambah) === '1';
  const types: Record<string, string> = i.types;
  const order = `${list.sort}:${list.direction}`;
  const orders: Array<[string, Sort, 'asc' | 'desc', string]> = [
    ['name:asc', 'name', 'asc', i.sorts.name],
    ['programmes:desc', 'programmes', 'desc', i.sorts.programmes],
    ['state:asc', 'state', 'asc', i.sorts.state],
  ];

  return (
    <>
      <AdminHeading
        title={i.title}
        intro={format(i.intro, { count: found.length })}
        actions={
          !adding && (
            <Link href={href(list, [['tambah', '1']])} className={buttonClass('primary')}>
              <IconText icon="plus">{i.add}</IconText>
            </Link>
          )
        }
      />
      {adding && (
        <Card title={i.add} icon="building">
          <InstitutionForm locale={locale} t={t} noMatches={dict.directory.noMatches} cancelHref={here} />
        </Card>
      )}

      <ListToolbar action={base} query={query} placeholder={i.search} keep={listParamEntries({ ...list, page: 1 }, 'name', DEFAULT_SIZE)}>
        <FilterSelect
          label={i.sortBy}
          value={order}
          options={orders.map(([value, sort, direction, label]) => ({ value, label, href: href({ ...list, sort, direction, page: 1 }) }))}
        />
      </ListToolbar>

      {shown.items.length === 0 ? (
        <EmptyState icon="building" text={query ? format(i.noResults, { query }) : i.empty} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.items.map((row) => (
            <li key={row.id} className="group/row relative flex flex-col gap-4 rounded-[14px] border border-line bg-white p-4 transition-colors duration-150 hover:border-navy/30">
              <div className="flex items-start gap-3">
                <Monogram shortName={row.shortName} name={row.name} />
                <div className="min-w-0 flex-1 text-[15px] leading-snug">
                  <RowLink href={withFrom(`${base}/${row.id}`, here)}>{row.name}</RowLink>
                  <p className="truncate text-[13px] text-muted">{[types[row.type] ?? row.type, row.state].filter(Boolean).join(' · ')}</p>
                </div>
                {(gaps?.get(row.id)?.length ?? 0) > 0 && (
                  <span
                    title={format(i.gapsBadge, { count: gaps!.get(row.id)!.length })}
                    className="inline-flex flex-none items-center gap-1 rounded-full bg-warn-soft px-2 py-0.5 text-[12px] font-semibold tabular-nums text-warn-ink"
                  >
                    <AdminIcon name="alert" size={13} />
                    {gaps!.get(row.id)!.length}
                    <span className="sr-only">{format(i.gapsBadge, { count: gaps!.get(row.id)!.length })}</span>
                  </span>
                )}
              </div>
              <div className="mt-auto flex flex-col gap-2">
                {row.programmes > 0 ? (
                  <>
                    <p className="flex items-baseline justify-between text-[13px] text-muted">
                      <span>{format(t.home.publishedOf, { published: row.published, total: row.programmes })}</span>
                    </p>
                    <StackBar
                      label={row.name}
                      parts={[
                        { label: t.status.published, value: row.published, tone: 'ok' },
                        { label: i.columns.open, value: Math.max(0, row.programmes - row.published), tone: 'idle' },
                      ]}
                    />
                  </>
                ) : (
                  <p className="text-[13px] text-muted">{i.noProgrammes}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={shown.page} pageSize={list.pageSize} total={found.length} href={(page) => href({ ...list, page })} sizeHref={(pageSize) => href({ ...list, pageSize, page: 1 })} sizes={[12, 24, 48]} t={t.pagination} />
    </>
  );
}
