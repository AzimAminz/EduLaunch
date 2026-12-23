import Link from 'next/link';
import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { AdminIcon } from '@/components/admin/icons';
import { ProgrammeTable } from '@/components/admin/programme-table';
import { PublishSelection } from '@/components/admin/publish-selection';
import { FilterSelect } from '@/components/admin/filter-select';
import { AdminHeading, FilterPills, ListToolbar, LoadError, Pagination, STATUS_TONE, focusRing } from '@/components/admin/ui';
import { StudyLevel } from '@edulaunch/contracts';
import { ProgrammeSorts, RequirementFilters, ReviewStatus, getProgrammeCounts, getProgrammeFacets, listAdminInstitutions, listProgrammes } from '@/lib/admin/api';
import { listParamEntries, readListParams, type ListParams } from '@/lib/admin/list-params';
import { publishList } from '@/lib/admin/publish-list';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * Programme list (Figma A5): search by name, code, NEC or institution; filter by institution, level, state and
 * requirements; tabs for each status and the work waiting (changes, no requirements, translation); sort by a column,
 * newest change first; page through. Everything lives in the address (`?institusi=…&peringkat=…&negeri=…&keadaan=…&status=…&syarat=tiada|ubah|bahasa&q=…`),
 * so a filtered, sorted page can be linked to. Programmes are added from their institution's page.
 */
export default async function AdminProgrammesPage({ params, searchParams }: PageProps<'/[lang]/admin/program'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <Programmes locale={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
type FilterKey = 'q' | 'status' | 'institusi' | 'syarat' | 'peringkat' | 'negeri' | 'keadaan';
type Filters = Partial<Record<FilterKey, string>>;
type Sort = (typeof ProgrammeSorts)[number];
// Newest change first: the work an admin did last is at the top.
const SORT = 'updated' as const;
const SORT_DIRECTION = 'desc' as const;

async function Programmes({ locale, dict, searchParams }: { locale: Locale; dict: Dictionary; searchParams: Search }) {
  await requireRole(locale, 'admin');
  const t = dict.admin;
  const sp = await searchParams;
  const query = first(sp.q)?.trim().slice(0, 100) ?? '';
  const status = ReviewStatus.safeParse(first(sp.status)).data;
  const institutionId = z.uuid().safeParse(first(sp.institusi)).data;
  const level = StudyLevel.safeParse(first(sp.peringkat)).data;
  const state = first(sp.negeri)?.trim().slice(0, 80) || undefined;
  const requirements = z.enum(RequirementFilters).safeParse(first(sp.keadaan)).data;
  // The work tabs: published without requirements, with changes, or waiting for translation.
  const missing = first(sp.syarat) === 'tiada';
  const changed = first(sp.syarat) === 'ubah';
  const untranslated = first(sp.syarat) === 'bahasa';
  const list = readListParams<Sort>(sp, ProgrammeSorts, SORT, 20, SORT_DIRECTION);
  const base = `/${locale}/admin/program`;
  const dropdowns = { query, institutionId, level, state, requirements };

  let page, institutions, counts, facets, publish;
  try {
    const token = (await getAccessToken())!;
    [page, institutions, counts, facets] = await Promise.all([
      listProgrammes(token, { ...dropdowns, status, missingRequirements: missing, withChanges: changed, untranslated, sort: list.sort, direction: list.direction, page: list.page, pageSize: list.pageSize }),
      listAdminInstitutions(token),
      // How many each tab would show under the same search and dropdowns, in one request.
      getProgrammeCounts(token, dropdowns),
      getProgrammeFacets(token),
    ]);
    // The whole list can be published from here too, except in the views of programmes without requirements or translations.
    publish = missing || untranslated ? null : await publishList(token, page.items, { ...dropdowns, status: changed ? 'published' : status });
  } catch {
    return <LoadError text={t.errors.generic} />;
  }
  const filters: Filters = { q: query || undefined, status, institusi: institutionId, syarat: missing ? 'tiada' : changed ? 'ubah' : untranslated ? 'bahasa' : undefined, peringkat: level, negeri: state, keadaan: requirements };

  /** The current address with some filters or the sort changed; a new filter or sort goes back to page 1. */
  const href = (change: Filters, next: ListParams<Sort> = { ...list, page: 1 }) => {
    const entries = Object.entries({ ...filters, ...change }).filter((e): e is [string, string] => !!e[1]);
    const qs = new URLSearchParams([...entries, ...listParamEntries(next, SORT, 20, SORT_DIRECTION)]).toString();
    return qs ? `${base}?${qs}` : base;
  };
  // A page past the end (for example after a filter shrank the list) goes to the last page.
  const last = Math.max(1, Math.ceil(page.total / page.pageSize));
  if (list.page > last) redirect(href({}, { ...list, page: last }));
  const here = href({}, list);
  const filtered = !!(query || status || institutionId || level || state || requirements || missing || changed || untranslated);
  const onTab = !status && !missing && !changed && !untranslated;
  const pills = [
    { label: t.programmes.all, count: counts.all, current: onTab, href: href({ status: undefined, syarat: undefined }) },
    // Empty statuses are left out, unless it is the one being looked at.
    ...ReviewStatus.options
      .map((s) => ({ label: t.status[s], count: counts.byStatus[s] ?? 0, current: status === s && !missing && !changed && !untranslated, href: href({ status: s, syarat: undefined }), tone: STATUS_TONE[s] }))
      .filter((p) => p.count > 0 || p.current),
    ...(counts.withChanges > 0 || changed ? [{ label: t.programmes.changeBadge, count: counts.withChanges, current: changed, href: href({ status: undefined, syarat: 'ubah' }), tone: 'warn' as const }] : []),
    ...(counts.missingRequirements > 0 || missing ? [{ label: t.programmes.missingRequirements, count: counts.missingRequirements, current: missing, href: href({ status: undefined, syarat: 'tiada' }), tone: 'warn' as const }] : []),
    ...(counts.untranslated > 0 || untranslated ? [{ label: t.programmes.untranslated, count: counts.untranslated, current: untranslated, href: href({ status: undefined, syarat: 'bahasa' }), tone: 'warn' as const }] : []),
  ];
  /** One dropdown of the filter row: "all" first, then each value. */
  const select = (key: FilterKey, label: string, all: string, options: Array<{ value: string; label: string }>) => (
    <FilterSelect label={label} value={filters[key] ?? ''} options={[{ value: '', label: all, href: href({ [key]: undefined }) }, ...options.map((o) => ({ ...o, href: href({ [key]: o.value }) }))]} />
  );
  const levelNames: Record<string, string> = dict.levels;

  return (
    <>
      <AdminHeading title={t.programmes.title} intro={format(t.programmes.intro, { total: counts.all })} />
      <div className="flex flex-col gap-3">
        <ListToolbar
          action={base}
          query={query}
          placeholder={t.programmes.searchAll}
          many
          keep={[...Object.entries({ ...filters, q: undefined }).filter((e): e is [string, string] => !!e[1]), ...listParamEntries({ ...list, page: 1 }, SORT, 20, SORT_DIRECTION)]}
        >
          {select('institusi', t.programmes.columns.institution, t.programmes.allInstitutions, institutions.map((i) => ({ value: i.id, label: i.shortName ? `${i.shortName} · ${i.name}` : i.name })))}
          {select('peringkat', t.programmes.columns.level, t.programmes.allLevels, facets.levels.map((f) => ({ value: f.value, label: `${levelNames[f.value] ?? f.value} (${f.count})` })))}
          {facets.states.length > 1 && select('negeri', t.programmes.state, t.programmes.allStates, facets.states.map((f) => ({ value: f.value, label: `${f.value} (${f.count})` })))}
          {select('keadaan', t.programmes.columns.requirements, t.programmes.allRequirements, RequirementFilters.map((r) => ({ value: r, label: t.programmes.requirementFilter[r] })))}
          {filtered && (
            <Link href={base} className={`inline-flex h-10 items-center gap-1.5 rounded-[10px] px-2 text-sm font-semibold text-info-ink underline-offset-2 hover:underline ${focusRing}`}>
              <AdminIcon name="x" size={15} />
              {t.programmes.clearFilters}
            </Link>
          )}
        </ListToolbar>
        <FilterPills label={t.programmes.columns.status} items={pills} />
      </div>

      <PublishSelection
        key={`${institutionId}|${status}|${query}|${filters.syarat}|${level}|${state}|${requirements}`}
        locale={locale}
        filters={{ institutionId, status: changed ? 'published' : status, q: query, level, state, requirements }}
        page={publish?.page ?? []}
        total={publish?.total ?? 0}
        t={t.programmes.publish}
        errors={t.errors}
      >
      <div className="flex flex-col gap-3">
        <ProgrammeTable
          layout="institution"
          holds={publish?.holds}
          rows={page.items}
          locale={locale}
          dict={dict}
          now={new Date().getTime()}
          from={here}
          showInstitution={!institutionId}
          empty={filtered ? t.programmes.noMatches : t.programmes.empty}
          sort={{ sort: list.sort, direction: list.direction, href: (sort, direction) => href({}, { ...list, sort, direction, page: 1 }) }}
        />
        <Pagination page={page.page} pageSize={page.pageSize} total={page.total} href={(p) => href({}, { ...list, page: p })} sizeHref={(pageSize) => href({}, { ...list, pageSize, page: 1 })} unit={t.programmes.unit} t={t.pagination} />
      </div>
      </PublishSelection>
    </>
  );
}
