import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AddInstitution } from '@/components/admin/add-institution';
import { AdminIcon } from '@/components/admin/icons';
import { StackBar } from '@/components/admin/charts';
import { FilterSelect } from '@/components/admin/filter-select';
import { AdminHeading, EmptyState, ListToolbar, LoadError, Monogram, Pagination, RowLink } from '@/components/admin/ui';
import { withFrom } from '@/lib/admin/trail';
import { DataGaps, getDataGaps, listAdminInstitutions, type AdminInstitution } from '@/lib/admin/api';
import { gapsByInstitution, notFetched } from '@/lib/admin/data-gaps';
import { placeOf } from '@/lib/admin/campuses';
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
  // Institutions with missing data come first, so the admin sees what needs attention before the rest.
  const needs = (r: AdminInstitution) => ((gaps?.get(r.id)?.length ?? 0) > 0 ? 0 : 1);
  const shown = pageOf(sortInstitutions(found, list, locale).sort((a, b) => needs(a) - needs(b)), list.page, list.pageSize);

  const href = (next: ListParams<Sort>, extra: Array<[string, string]> = []) => {
    const qs = new URLSearchParams([...(query ? [['q', query] as [string, string]] : []), ...listParamEntries(next, 'name', DEFAULT_SIZE), ...extra]).toString();
    return qs ? `${base}?${qs}` : base;
  };
  const here = href(list);
  const types: Record<string, string> = i.types;
  // Where it is, from its programmes' campuses: the one state, or how many campuses in how many states.
  const place = (row: AdminInstitution) => placeOf(row, i.campusCount);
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
          // Institutions already added from ePanduan are marked in the list; ?tambah=1 opens it straight away.
          <AddInstitution locale={locale} t={t} noMatches={dict.directory.noMatches} taken={rows.flatMap((x) => (x.epanduanCode ? [x.epanduanCode] : []))} names={rows.map((x) => x.name)} startOpen={first(sp.tambah) === '1'} />
        }
      />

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
          {shown.items.map((row) => { const missing = gaps?.get(row.id) ?? []; return (
            <li key={row.id} className={`group/row relative flex flex-col gap-4 rounded-[14px] border bg-white p-4 transition-colors duration-150 hover:border-navy/30 ${missing.length > 0 ? 'border-bad/40' : 'border-line'}`}>
              <div className="flex items-start gap-3">
                <Monogram shortName={row.shortName} name={row.name} />
                <div className="min-w-0 flex-1 text-[15px] leading-snug">
                  <RowLink href={withFrom(`${base}/${row.id}`, here)}>{row.name}</RowLink>
                  <p className="truncate text-[13px] text-muted">{[types[row.type] ?? row.type, place(row)].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              {missing.length > 0 && (
                <>
                  {/* A round count on the corner, like a notification: how many programmes miss something. */}
                  <span
                    title={format(i.gapsBadge, { count: missing.length })}
                    className="absolute -right-2 -top-2 z-10 flex h-6 min-w-6 items-center justify-center rounded-full bg-bad px-1.5 text-[12px] font-bold tabular-nums text-white ring-2 ring-white"
                  >
                    {missing.length}
                    <span className="sr-only">{format(i.gapsBadge, { count: missing.length })}</span>
                  </span>
                  {/* Which data is empty, and in how many programmes. */}
                  <ul className="flex flex-col gap-1 text-[13px]" aria-label={t.dataGaps.title}>
                    {DataGaps.map((gap) => [gap, missing.filter((m) => m.gaps.includes(gap)).length] as const)
                      .filter(([, n]) => n > 0)
                      .map(([gap, n]) => (
                        <li key={gap} className="flex items-center gap-2">
                          <AdminIcon name={notFetched(gap) ? 'info' : 'alert'} size={14} className={notFetched(gap) ? 'text-info' : 'text-bad'} />
                          <span className="min-w-0 flex-1 truncate">{notFetched(gap) ? format(t.dataGaps.notFetched, { gap: t.dataGaps.gaps[gap] }) : t.dataGaps.gaps[gap]}</span>
                          <span className="font-semibold tabular-nums">{n}</span>
                        </li>
                      ))}
                  </ul>
                </>
              )}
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
          ); })}
        </ul>
      )}
      <Pagination page={shown.page} pageSize={list.pageSize} total={found.length} href={(page) => href({ ...list, page })} sizeHref={(pageSize) => href({ ...list, pageSize, page: 1 })} sizes={[12, 24, 48]} t={t.pagination} />
    </>
  );
}
