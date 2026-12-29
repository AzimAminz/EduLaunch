import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { notFound, redirect } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { z } from 'zod';
import { EpanduanCategories, SharedEpanduanCodes, StudyLevel } from '@edulaunch/contracts';
import { KpmImport, KvImport } from '@/components/admin/after-form3-import';
import { EpanduanImport } from '@/components/admin/epanduan-import';
import { RereadRequirements } from '@/components/admin/reread-requirements';
import { CatalogueDataActions } from '@/components/admin/catalogue-data-actions';
import { loadCatalogueData } from '@/lib/admin/catalogue-data';
import { InstitutionDangerZone } from '@/components/admin/institution-danger-zone';
import { InstitutionForm } from '@/components/admin/institution-form';
import { InstitutionSources } from '@/components/admin/institution-sources';
import { AdminIcon, type AdminIconName } from '@/components/admin/icons';
import { FilterSelect } from '@/components/admin/filter-select';
import { ProgrammeTable } from '@/components/admin/programme-table';
import { PublishSelection } from '@/components/admin/publish-selection';
import { ProspectusPanel } from '@/components/admin/prospectus-panel';
import { AdminHeading, AdminTabs, ButtonLink, Card, EmptyState, FilterPills, IconTile, ListToolbar, LoadError, Monogram, MoreLink, Pagination, buttonClass, focusRing, timeAgo, type Tone } from '@/components/admin/ui';
import { readFrom, withFrom } from '@/lib/admin/trail';
import { AdminApiError, ProgrammeSorts, RequirementFilters, ReviewStatus, getAfterForm3, getDataGaps, getProgrammeFacets, getInstitutionDetail, latestEpanduanRun, latestProspectusRun, listInstitutionProgrammes, listNecFields, listProgrammes, listSpecialRequirements, type InstitutionDetail } from '@/lib/admin/api';
import { publishList } from '@/lib/admin/publish-list';
import { fixHref, notFetched } from '@/lib/admin/data-gaps';
import { campusSummary, placeOf } from '@/lib/admin/campuses';
import { DataGaps } from '@/lib/admin/api';
import { afterForm3Source } from '@/lib/admin/after-form3';
import { compareFound } from '@/lib/admin/epanduan-import';
import { listParamEntries, readListParams, type ListParams } from '@/lib/admin/list-params';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

const TABS = ['ringkasan', 'program', 'import', 'tetapan'] as const;
type Tab = (typeof TABS)[number];
type Props = PageProps<'/[lang]/admin/institusi/[id]'>;
type Sort = (typeof ProgrammeSorts)[number];
const TAB_ICON: Record<Tab, AdminIconName> = { ringkasan: 'dashboard', program: 'programme', import: 'rotate', tetapan: 'sliders' };

/**
 * An institution's profile, the home of its data: summary, programmes (added by hand now, found from its sources
 * later), official sources, and settings with the delete.
 */
const FILTER_KEYS = ['q', 'peringkat', 'kampus', 'fakulti', 'status', 'syarat'] as const;
type FilterKey = (typeof FILTER_KEYS)[number];

export default async function InstitutionPage({ params, searchParams }: Props) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      {/* The institution id and the tab are only known at request time. */}
      <Institution locale={lang} dict={dict} params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Institution({ locale, dict, params, searchParams }: { locale: Locale; dict: Dictionary; params: Props['params']; searchParams: Props['searchParams'] }) {
  const { id } = await params;
  // A malformed link is treated like an institution that does not exist.
  if (!z.uuid().safeParse(id).success) notFound();
  await requireRole(locale, 'admin');
  const sp = await searchParams;
  // The sources now live in Settings, and the old "Kualiti" tab is the summary's requirements list; old addresses still work.
  if (sp.tab === 'data') sp.fokus = 'syarat';
  const tab: Tab = sp.tab === 'sumber' ? 'tetapan' : (TABS.find((x) => x === sp.tab) ?? 'ringkasan');
  const list = readListParams<Sort>(sp, ProgrammeSorts, 'name');
  const query = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim().slice(0, 100) ?? '';
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const status = ReviewStatus.safeParse(one(sp.status)).data;
  // The programme tab's filters, by their Malay names in the address.
  const level = StudyLevel.safeParse(one(sp.peringkat)).data;
  const campus = one(sp.kampus)?.trim().slice(0, 160) || undefined;
  const faculty = one(sp.fakulti)?.trim().slice(0, 160) || undefined;
  const requirements = z.enum(RequirementFilters).safeParse(one(sp.syarat)).data;
  const from = readFrom(sp.dari, locale);
  const t = dict.admin;
  const i = t.institutions;

  let institution: InstitutionDetail;
  let programmes;
  let publish;
  let facets;
  const filters = { query, institutionId: id, status, level, campus, faculty, requirements };
  try {
    const token = (await getAccessToken())!;
    [institution, programmes, facets] = await Promise.all([
      getInstitutionDetail(token, id),
      tab === 'program' ? listProgrammes(token, { ...filters, sort: list.sort, direction: list.direction, page: list.page, pageSize: list.pageSize }) : null,
      tab === 'program' ? getProgrammeFacets(token, id) : null,
    ]);
    if (programmes) publish = await publishList(token, programmes.items, filters);
  } catch (err) {
    if (err instanceof AdminApiError && err.status === 404) notFound();
    return <LoadError text={t.errors.generic} />;
  }
  const base = `/${locale}/admin/institusi/${id}`;
  const types: Record<string, string> = i.types;
  const tabLabel: Record<Tab, string> = { ringkasan: i.tabs.summary, program: i.tabs.programmes, import: i.tabs.import, tetapan: i.tabs.settings };
  const tabCount: Partial<Record<Tab, number>> = { program: institution.programmes };
  /** A tab's address; `dari` stays so the breadcrumb still returns to the list the admin came from. */
  const tabHref = (key: Tab, extra: Array<[string, string]> = []) => {
    const qs = new URLSearchParams([...(key === 'ringkasan' ? [] : [['tab', key] as [string, string]]), ...extra, ...(from ? [['dari', from] as [string, string]] : [])]).toString();
    return qs ? `${base}?${qs}` : base;
  };
  /** The programme tab's address with a search, filter, sort or page; the defaults are left out. */
  const current: Record<FilterKey, string | undefined> = { q: query || undefined, status, peringkat: level, kampus: campus, fakulti: faculty, syarat: requirements };
  const filterEntries = (change: Partial<Record<FilterKey, string | undefined>> = {}) =>
    FILTER_KEYS.flatMap((k) => {
      const v = k in change ? change[k] : current[k];
      return v ? [[k, v] as [string, string]] : [];
    });
  const programmeHref = (p: ListParams<Sort>, change: Partial<Record<FilterKey, string | undefined>> = {}) => tabHref('program', [...filterEntries(change), ...listParamEntries(p, 'name')]);
  const filtered = FILTER_KEYS.some((k) => current[k]);
  /** One dropdown of the filter row: "all" first, then each value with how many programmes have it. */
  const filterSelect = (key: FilterKey, label: string, all: string, options: Array<{ value: string; label: string }>) => (
    <FilterSelect
      label={label}
      value={current[key] ?? ''}
      options={[{ value: '', label: all, href: programmeHref({ ...list, page: 1 }, { [key]: undefined }) }, ...options.map((o) => ({ ...o, href: programmeHref({ ...list, page: 1 }, { [key]: o.value }) }))]}
    />
  );
  // A page past the end goes to the last page.
  if (programmes && list.page > 1 && programmes.items.length === 0) redirect(programmeHref({ ...list, page: Math.max(1, Math.ceil(programmes.total / programmes.pageSize)) }));
  const here = tab === 'program' ? programmeHref(list) : tabHref(tab);
  const crumbs = [{ label: t.nav.institutions, href: from && from.split('?')[0] === `/${locale}/admin/institusi` ? from : `/${locale}/admin/institusi` }];

  return (
    <>
      <AdminHeading
        crumbs={crumbs}
        current={institution.shortName ?? institution.name}
        lead={<Monogram size="lg" shortName={institution.shortName} name={institution.name} />}
        title={institution.name}
        intro={[types[institution.type] ?? institution.type, placeOf(institution, i.campusCount)].filter(Boolean).join(' · ')}
        actions={
          <ButtonLink href={`/${locale}/admin/program/baharu?institusi=${id}`} primary icon="plus">
            {i.addHere}
          </ButtonLink>
        }
      />
      <AdminTabs label={institution.name} items={TABS.map((key) => ({ href: tabHref(key), label: tabLabel[key], icon: TAB_ICON[key], current: key === tab, count: tabCount[key] }))} />

      {tab === 'ringkasan' && <Summary locale={locale} dict={dict} institution={institution} here={here} tabHref={tabHref} sp={sp} />}
      {tab === 'program' && programmes && publish && (
        <>
          <ListToolbar
            action={base}
            query={query}
            placeholder={t.programmes.searchHereCode}
            many
            keep={[['tab', 'program'], ...filterEntries({ q: undefined }), ...(from ? [['dari', from] as [string, string]] : []), ...listParamEntries({ ...list, page: 1 }, 'name')]}
          >
            {facets && facets.levels.length > 1 && filterSelect('peringkat', t.programmes.columns.level, t.programmes.allLevels, facets.levels.map((f) => ({ value: f.value, label: `${(dict.levels as Record<string, string>)[f.value] ?? f.value} (${f.count})` })))}
            {facets && facets.campuses.length > 1 && filterSelect('kampus', t.programmes.campus, t.programmes.allCampuses, facets.campuses.map((f) => ({ value: f.value, label: `${f.value} (${f.count})` })))}
            {/* Faculty is shown once some programme has one. */}
            {facets && facets.faculties.length > 0 && filterSelect('fakulti', t.programmes.faculty, t.programmes.allFaculties, facets.faculties.map((f) => ({ value: f.value, label: `${f.value} (${f.count})` })))}
            {filterSelect('status', t.programmes.columns.status, t.programmes.allStatus, ReviewStatus.options.map((s) => ({ value: s, label: t.status[s] })))}
            {filterSelect('syarat', t.programmes.columns.requirements, t.programmes.allRequirements, RequirementFilters.map((r) => ({ value: r, label: t.programmes.requirementFilter[r] })))}
            {filtered && (
              <Link href={tabHref('program', listParamEntries({ ...list, page: 1 }, 'name'))} className={`inline-flex h-10 items-center rounded-[10px] px-2 text-sm font-semibold text-info-ink underline-offset-2 hover:underline ${focusRing}`}>
                {t.programmes.clearFilters}
              </Link>
            )}
          </ListToolbar>
          {/* Another filter starts a new selection; another page keeps it. */}
          <PublishSelection key={filterEntries().map((e) => e.join('=')).join('&')} locale={locale} filters={{ institutionId: id, status, q: query, level, campus, faculty, requirements }} page={publish.page} total={publish.total} t={t.programmes.publish} errors={t.errors}>
          <div className="flex flex-col gap-3">
            <ProgrammeTable
              holds={publish.holds}
              rows={programmes.items}
              locale={locale}
              dict={dict}
              now={new Date().getTime()}
              from={here}
              showInstitution={false}
              layout="institution"
              empty={filtered ? t.programmes.noMatches : i.noProgrammesYet}
              sort={{ sort: list.sort, direction: list.direction, href: (sort, direction) => programmeHref({ ...list, sort, direction, page: 1 }) }}
            />
            <Pagination page={programmes.page} pageSize={programmes.pageSize} total={programmes.total} href={(page) => programmeHref({ ...list, page })} sizeHref={(pageSize) => programmeHref({ ...list, pageSize, page: 1 })} unit={t.programmes.unit} t={t.pagination} />
          </div>
          </PublishSelection>
        </>
      )}
      {tab === 'import' && (
        // KPM's schools and Kolej Vokasional have an import of their own; they are not in ePanduan.
        // ePanduan first when the institution has a code, with its prospectus PDF as a second way (for programmes
        // ePanduan does not list); the prospectus PDF only, for an institution outside ePanduan.
        afterForm3Source(institution.type) ? (
          <AfterForm3Tab locale={locale} dict={dict} institution={institution} />
        ) : institution.epanduanCode ? (
          <>
            <ImportTab locale={locale} dict={dict} institution={institution} />
            <details className="group rounded-[16px] border border-line bg-white">
              <summary className={`flex cursor-pointer list-none items-center gap-3 rounded-[16px] px-4 py-3.5 hover:bg-bg/60 sm:px-5 [&::-webkit-details-marker]:hidden ${focusRing}`}>
                <IconTile icon="draft" tone="idle" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold">{i.prospectus.otherWay}</span>
                  <span className="text-[13px] text-muted">{i.prospectus.otherWayBody}</span>
                </span>
                <AdminIcon name="chevronDown" size={18} className="shrink-0 text-muted transition-transform duration-150 group-open:rotate-180" />
              </summary>
              <div className="border-t border-line p-3 sm:p-4">
                <ProspectusCard locale={locale} dict={dict} institutionId={institution.id} />
              </div>
            </details>
          </>
        ) : (
          <ProspectusCard locale={locale} dict={dict} institutionId={institution.id} settingsHref={tabHref('tetapan')} />
        )
      )}
      {tab === 'tetapan' && (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Card title={i.settingsTitle} icon="building">
            {/* Keyed on the stored values, so a change saved elsewhere shows when the tab opens again. */}
            <InstitutionForm
              key={JSON.stringify([institution.name, institution.shortName, institution.type, institution.state, institution.websiteUrl])}
              locale={locale}
              t={t}
              noMatches={dict.directory.noMatches}
              values={institution}
            />
          </Card>
          <div className="flex min-w-0 flex-col gap-4">
            <Card title={i.sourcesTitle} icon="link">
              <InstitutionSources locale={locale} institution={institution} t={t} noMatches={dict.directory.noMatches} />
            </Card>
            <InstitutionDangerZone locale={locale} institution={institution} confirmationText={institution.shortName ?? institution.name} t={t} />
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The institution at a glance: its programme counts (each opens the matching list), what needs doing here (drafts
 * to check and publish, published programmes with newer drafts, published ones students cannot yet check against), and the facts
 * an admin checks the data against: the institution itself, its last ePanduan read and its official sources.
 */
const FOCUS = ['syarat', 'data', 'ubah', 'draf'] as const;
type Focus = (typeof FOCUS)[number];
/** Rows per page in "Perlu perhatian": the card keeps one height however much there is. */
const PAGE = 5;
type Extra = Array<[string, string]>;

/**
 * Ringkasan: four numbers to read at a glance, one "needs attention" card with a tab per kind of work and five rows a
 * page (so the page never grows long), and the institution's facts in one card beside it.
 */
async function Summary({ locale, dict, institution, here, tabHref, sp }: { locale: Locale; dict: Dictionary; institution: InstitutionDetail; here: string; tabHref: (key: Tab, extra?: Extra) => string; sp: Awaited<Props['searchParams']> }) {
  const t = dict.admin;
  const s = t.institutions.summary;
  const i = t.institutions;
  const g = t.dataGaps;
  const types: Record<string, string> = i.types;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const page = Math.max(1, Number(one(sp.hal)) || 1);
  const gap = DataGaps.find((x) => x === one(sp.jenis));

  let gaps, changes, draft, run, report;
  try {
    const token = (await getAccessToken())!;
    const wanted = one(sp.fokus);
    const at = (f: Focus) => (wanted === f ? page : 1);
    const few = (f: Focus) => ({ institutionId: institution.id, sort: 'updated' as const, direction: 'desc' as const, page: at(f), pageSize: PAGE });
    [gaps, changes, draft, run, report] = await Promise.all([
      // Published programmes of this institution with empty data, merit (not in the ePanduan fetch) included.
      getDataGaps(token).then((d) => d.items.filter((r) => r.institutionId === institution.id && r.gaps.length > 0)),
      listProgrammes(token, { ...few('ubah'), withChanges: true }),
      listProgrammes(token, { ...few('draf'), status: 'draft' }),
      institution.epanduanCode ? latestEpanduanRun(token, institution.epanduanCode).then((r) => r.run).catch(() => null) : Promise.resolve(null),
      // Entry requirements route by route (missing, Syarat Khas not read); the summary still shows without them.
      loadCatalogueData(token, institution.id).catch(() => null),
    ]);
  } catch {
    return <LoadError text={t.errors.generic} />;
  }
  const now = new Date().getTime();
  const admin = `/${locale}/admin`;
  const slots = report?.slots.filter((x) => x.issues.length > 0) ?? [];
  const reading = report?.slots.filter((x) => x.special === 'pending').length ?? 0;
  const routes: Record<string, string> = dict.requirements.routes;
  const d = i.data;
  const counts: Record<Focus, number> = { syarat: slots.length, data: gaps.length, ubah: changes.total, draf: draft.total };
  const asked = FOCUS.find((f) => f === one(sp.fokus));
  const focus: Focus | undefined = asked && counts[asked] > 0 ? asked : FOCUS.find((f) => counts[f] > 0);
  const focusHref = (f: Focus, extra: Extra = []) => `${tabHref('ringkasan', [['fokus', f], ...extra])}#perhatian`;
  // Red only when something can be fixed now; blue when all that is empty is merit, which ePanduan does not publish.
  const onlyMerit = gaps.length > 0 && gaps.every((r) => r.gaps.every(notFetched));
  const tiles: Array<{ label: string; value: ReactNode; tone: Tone; href: string; icon: AdminIconName }> = [
    { label: s.statPublished, value: <>{institution.published}<span className="text-[15px] font-semibold text-muted">/{institution.programmes}</span></>, tone: institution.published === institution.programmes ? 'ok' : 'idle', href: tabHref('program'), icon: institution.published === institution.programmes ? 'check' : 'programme' },
    { label: s.statData, value: gaps.length, tone: gaps.length === 0 ? 'ok' : onlyMerit ? 'info' : 'bad', href: focusHref('data'), icon: gaps.length === 0 ? 'check' : onlyMerit ? 'info' : 'alert' },
    { label: s.statRequirements, value: report ? slots.length : '—', tone: !report ? 'idle' : slots.length ? 'bad' : 'ok', href: focusHref('syarat'), icon: !report ? 'listChecks' : slots.length ? 'listChecks' : 'check' },
    { label: s.statChanges, value: changes.total, tone: changes.total ? 'warn' : 'ok', href: focusHref('ubah'), icon: changes.total ? 'eyeOff' : 'check' },
    { label: s.statDrafts, value: draft.total, tone: draft.total ? 'info' : 'ok', href: focusHref('draf'), icon: draft.total ? 'pencil' : 'check' },
  ];

  // The rows of the open tab, one page of them.
  const shownGaps = gap ? gaps.filter((r) => r.gaps.includes(gap)) : gaps;
  const total = focus === 'syarat' ? slots.length : focus === 'data' ? shownGaps.length : focus === 'ubah' ? changes.total : focus === 'draf' ? draft.total : 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const current = Math.min(page, pages);
  const pageHref = (n: number) => focusHref(focus!, [...(gap && focus === 'data' ? [['jenis', gap] as [string, string]] : []), ...(n > 1 ? [['hal', String(n)] as [string, string]] : [])]);
  const kinds = DataGaps.map((k) => [k, gaps.filter((r) => r.gaps.includes(k)).length] as const).filter(([, n]) => n > 0);

  const programmeRow = (id: string, name: string, side: ReactNode, action?: ReactNode, key = id) => (
    <li key={key} className="flex min-h-[52px] items-center gap-3 border-t border-[#edf0f5] px-4 py-2 first:border-t-0 sm:px-5">
      <div className="flex min-w-0 flex-1 flex-col">
        <Link href={withFrom(`${admin}/program/${id}`, here)} className="truncate text-sm font-medium hover:underline">
          {name}
        </Link>
        <span className="truncate text-[12px] text-muted">{side}</span>
      </div>
      {action}
    </li>
  );
  const rows =
    focus === 'syarat'
      ? slots.slice((current - 1) * PAGE, current * PAGE).map((x) =>
          programmeRow(
            x.programId,
            `${x.programmeName} · ${routes[x.route] ?? x.route}`,
            <span className="text-bad-ink">{x.issues.map((k) => d.labels[k]).join(' · ')}</span>,
            <Link href={withFrom(`${admin}/program/${x.programId}?tab=syarat`, here)} className={`${buttonClass('secondary', 'sm')} shrink-0`}>
              {s.open}
            </Link>,
            `${x.programId}|${x.route}|${x.category}`,
          ),
        )
      : focus === 'data'
      ? shownGaps.slice((current - 1) * PAGE, current * PAGE).map((r) =>
          programmeRow(
            r.programmeId,
            r.programmeName,
            r.gaps.map((x, n) => (
              <span key={x} className={notFetched(x) ? 'text-info' : 'text-bad-ink'}>
                {n > 0 && <span className="text-muted"> · </span>}
                {g.gaps[x]}
              </span>
            )),
            <Link href={withFrom(fixHref(r.gaps.find((x) => !notFetched(x)) ?? r.gaps[0]!, r.programmeId, admin), here)} className={`${buttonClass('secondary', 'sm')} shrink-0`}>
              {s.fill}
            </Link>,
          ),
        )
      : (focus === 'ubah' ? changes : focus === 'draf' ? draft : null)?.items.map((p) => programmeRow(p.id, p.name, timeAgo(p.updatedAt, now, t))) ?? [];

  const after3 = afterForm3Source(institution.type);
  const dash = <span className="text-muted">—</span>;
  // Campuses come from the programmes (ePanduan lists them per programme); an admin's state is the fallback.
  const campus = campusSummary(institution.campuses, institution.state);
  const campusText: ReactNode =
    campus.list.length === 0 ? (
      (campus.fallback ?? dash)
    ) : campus.list.length === 1 ? (
      campus.single
    ) : (
      <details className="group text-right">
        <summary className="cursor-pointer list-none text-info hover:underline">{format(s.inStates, { count: campus.states.length || 1 })}</summary>
        <ul className="mt-1.5 flex flex-col gap-1 text-[13px] font-normal text-muted">
          {campus.list.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </details>
    );
  const facts: Array<[string, ReactNode]> = [
    [i.type, types[institution.type] ?? institution.type],
    [campus.list.length > 1 ? format(s.campuses, { count: campus.list.length }) : s.campus, campusText],
    [
      i.website,
      institution.websiteUrl ? (
        <a href={institution.websiteUrl} target="_blank" rel="noreferrer" className="break-all text-info hover:underline">
          {institution.websiteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
        </a>
      ) : (
        dash
      ),
    ],
    ...(after3 ? [] : ([[i.epanduanCode, institution.epanduanCode ?? dash]] as Array<[string, ReactNode]>)),
    [
      after3 ? i.tabs.import : s.lastImport,
      <Link key="import" href={tabHref('import')} className="text-info hover:underline">
        {after3
          ? i.afterForm3.sourceShort[after3]
          : !institution.epanduanCode
          ? s.noCode
          : !run
            ? s.neverImported
            : run.status === 'running'
              ? s.importRunning
              : run.status === 'failed'
                ? format(s.importFailed, { when: timeAgo(run.finishedAt ?? run.startedAt, now, t) })
                : timeAgo(run.finishedAt ?? run.startedAt, now, t)}
      </Link>,
    ],
    [
      i.tabs.sources,
      <Link key="sources" href={tabHref('tetapan')} className="text-info hover:underline">
        {institution.sources.length ? format(s.sourcesCount, { count: institution.sources.length }) : s.add}
      </Link>,
    ],
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Four numbers: what is live, and the three kinds of work, each opening its list below. */}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {tiles.map((x) => (
          <li key={x.label}>
            <Link href={x.href} className={`group flex h-full items-center gap-3 rounded-[14px] border border-line bg-white p-4 transition-colors duration-150 hover:border-navy/30 ${focusRing}`}>
              <IconTile icon={x.icon} tone={x.tone} size="sm" />
              <span className="flex min-w-0 flex-col">
                <span className="text-[24px] font-bold leading-none tracking-[-0.02em] tabular-nums">{x.value}</span>
                <span className="mt-1 text-[13px] leading-snug text-muted">{x.label}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {institution.programmes === 0 ? (
            <EmptyState icon="programme" text={after3 ? i.afterForm3.nothingYet : s.nothingYet} action={<ButtonLink href={tabHref('import')} icon="rotate">{after3 ? i.tabs.import : t.home.importAction}</ButtonLink>} />
          ) : !focus ? (
            <EmptyState done text={s.allClear} />
          ) : (
            <section id="perhatian" className="flex min-w-0 scroll-mt-4 flex-col rounded-[14px] border border-line bg-white">
              <div className="flex flex-col gap-3 px-4 pb-3 pt-4 sm:px-5">
                <h2 className="text-[15px] font-semibold">{s.attention}</h2>
                <FilterPills
                  label={s.attention}
                  items={FOCUS.filter((f) => counts[f] > 0).map((f) => ({ href: focusHref(f), label: s.focus[f], count: counts[f], current: f === focus }))}
                />
                {focus === 'data' && kinds.length > 1 && (
                  <ul className="flex flex-wrap gap-1.5" aria-label={g.title}>
                    {[[undefined, gaps.length] as const, ...kinds].map(([k, n]) => (
                      <li key={k ?? 'all'}>
                        <Link
                          href={focusHref('data', k ? [['jenis', k]] : [])}
                          aria-current={k === gap ? 'true' : undefined}
                          className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold ${focusRing} ${k === gap ? 'bg-navy/10 text-navy' : 'text-muted hover:bg-bg'}`}
                        >
                          {k ? g.gaps[k] : s.allGaps}
                          <span className="tabular-nums">{n}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {focus === 'syarat' && report && (
                  <>
                    {reading > 0 && (
                      <p className="flex items-center gap-2 text-[13px] text-info-ink">
                        <AdminIcon name="spinner" size={15} className="shrink-0 animate-spin motion-reduce:animate-none" />
                        {format(d.reading, { count: reading })}
                      </p>
                    )}
                    {/* Only the bulk fixes that have something to do. */}
                    <CatalogueDataActions
                      compact
                      locale={locale}
                      institutionId={institution.id}
                      counts={{ read_special: report.issues.special_failed + report.issues.special_unread, create_drafts: report.issues.missing, add_special: report.issues.without_special }}
                      t={d}
                      errors={t.errors}
                    />
                  </>
                )}
                {focus === 'data' && (gap ? notFetched(gap) : onlyMerit) && (
                  <p className="flex items-start gap-2 text-[13px] text-info-ink">
                    <AdminIcon name="info" size={15} className="mt-0.5 shrink-0" />
                    {s.meritNote}
                  </p>
                )}
              </div>
              <ul className="border-t border-[#edf0f5]">{rows}</ul>
              <div className="flex items-center justify-between gap-3 border-t border-[#edf0f5] px-4 py-2.5 text-[13px] text-muted sm:px-5">
                <span className="tabular-nums">{format(s.range, { from: (current - 1) * PAGE + 1, to: Math.min(current * PAGE, total), total })}</span>
                <span className="flex items-center gap-1">
                  {(focus === 'ubah' || focus === 'draf') && (
                    <Link href={focus === 'draf' ? `${tabHref('program')}&status=draft` : `${admin}/program?institusi=${institution.id}&syarat=ubah`} className="mr-2 font-semibold text-info hover:underline">
                      {s.seeAll}
                    </Link>
                  )}
                  {pages > 1 && (
                    <>
                      <PageStep href={current > 1 ? pageHref(current - 1) : null} label={s.prev} icon="arrowLeft" />
                      <PageStep href={current < pages ? pageHref(current + 1) : null} label={s.next} icon="arrowRight" />
                    </>
                  )}
                </span>
              </div>
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title={s.about} icon="building" action={<MoreLink href={tabHref('tetapan')}>{s.edit}</MoreLink>}>
            <dl className="flex flex-col">
              {facts.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 border-t border-[#edf0f5] py-2 text-sm first:border-t-0">
                  <dt className="flex-none text-muted">{label}</dt>
                  <dd className="min-w-0 text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          {institution.epanduanCode && institution.programmes > 0 && <RereadRequirements locale={locale} t={t.dataGaps.reread} errors={t.errors} institutionId={institution.id} />}
        </div>
      </div>
    </div>
  );
}

/** A previous or next page arrow; greyed out at either end. */
function PageStep({ href, label, icon }: { href: string | null; label: string; icon: AdminIconName }) {
  const box = 'flex size-8 items-center justify-center rounded-[8px] border border-line';
  return href ? (
    <Link href={href} aria-label={label} className={`${box} text-navy hover:border-navy/30 ${focusRing}`}>
      <AdminIcon name={icon} size={15} />
    </Link>
  ) : (
    <span aria-hidden className={`${box} text-[#c3cad6]`}>
      <AdminIcon name={icon} size={15} />
    </span>
  );
}

/** "Import ePanduan": the latest read of this institution's programmes on ePanduan, compared with the catalogue. */
/** Programmes read from the institution's own prospectus PDF by the local AI model, each with its quote. */
async function ProspectusCard({ locale, dict, institutionId, settingsHref }: { locale: Locale; dict: Dictionary; institutionId: string; settingsHref?: string }) {
  const t = dict.admin.institutions.prospectus;
  const token = (await getAccessToken())!;
  const [run, programmes] = await Promise.all([latestProspectusRun(token, institutionId).catch(() => null), listProgrammes(token, { institutionId, pageSize: 100 }).catch(() => null)]);
  return (
    <ProspectusPanel
      locale={locale}
      institutionId={institutionId}
      run={run}
      existing={(programmes?.items ?? []).map((p) => p.name.replace(/\s+/g, ' ').trim().toLowerCase())}
      levels={dict.levels as Record<string, string>}
      t={t}
      pagination={dict.admin.pagination}
      settingsHref={settingsHref}
      setCodeLabel={dict.admin.institutions.import.setCode}
    />
  );
}

/** The import of the two institutions after Form 3, each from its own official source. */
async function AfterForm3Tab({ locale, dict, institution }: { locale: Locale; dict: Dictionary; institution: InstitutionDetail }) {
  const t = dict.admin;
  let status;
  try {
    status = await getAfterForm3((await getAccessToken())!);
  } catch {
    return <LoadError text={t.errors.generic} />;
  }
  const { kv, kpm } = status;
  const common = { locale, institutionId: institution.id, programmes: institution.programmes, t };
  return afterForm3Source(institution.type) === 'kv' ? (
    <KvImport {...common} kv={kv} readWhen={kv.last ? timeAgo(kv.last.finishedAt ?? kv.last.startedAt, new Date().getTime(), t) : null} />
  ) : (
    <KpmImport {...common} kpm={kpm} checkedOn={kpm.checkedAt.toLocaleDateString(locale === 'ms' ? 'ms-MY' : 'en-MY', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' })} />
  );
}

async function ImportTab({ locale, dict, institution }: { locale: Locale; dict: Dictionary; institution: InstitutionDetail }) {
  const t = dict.admin;
  const m = t.institutions.import;
  const code = institution.epanduanCode;
  if (!code) {
    return (
      <EmptyState
        icon="rotate"
        text={m.noCode}
        action={
          <ButtonLink href={`/${locale}/admin/institusi/${institution.id}?tab=tetapan`} icon="sliders" primary>
            {m.setCode}
          </ButtonLink>
        }
      />
    );
  }
  let data;
  try {
    const token = (await getAccessToken())!;
    const [{ run }, existing, nec] = await Promise.all([latestEpanduanRun(token, code), listInstitutionProgrammes(token, institution.id), listNecFields(token)]);
    // Syarat Khas is read only for accepted programmes, so only catalogue codes are asked for.
    const special = await listSpecialRequirements(token, existing.flatMap((p) => (p.programCode ? [p.programCode] : [])));
    data = { run, existing, nec, special };
  } catch {
    return <LoadError text={t.errors.generic} />;
  }
  const { run, existing, nec, special } = data;
  const comparison = compareFound(run && run.status !== 'running' ? run.programmes : [], existing, new Set(nec.map((n) => n.code)));
  const now = new Date().getTime();
  return (
    <EpanduanImport
      // A newer read (or the end of one) starts the choice afresh.
      key={run ? `${run.id}:${run.status}` : 'none'}
      locale={locale}
      institutionId={institution.id}
      code={code}
      shared={SharedEpanduanCodes.includes(code)}
      run={
        run
          ? {
              status: run.status,
              pagesRead: run.pagesRead,
              currentCategory: run.currentCategory,
              categoryIndex: Math.max(1, (EpanduanCategories as readonly string[]).indexOf(run.currentCategory ?? '') + 1),
              categoryCount: EpanduanCategories.length,
              found: run.found,
              error: run.error,
              when: timeAgo(run.finishedAt ?? run.startedAt, now, t),
            }
          : null
      }
      rows={comparison.rows}
      special={special}
      missing={comparison.missing}
      counts={comparison.counts}
      t={t}
      levels={dict.levels}
    />
  );
}

