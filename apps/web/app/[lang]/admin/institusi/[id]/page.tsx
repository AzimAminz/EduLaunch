import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { notFound, redirect } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { z } from 'zod';
import { EpanduanCategories, SharedEpanduanCodes } from '@edulaunch/contracts';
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
import { PartsLegend, StackBar } from '@/components/admin/charts';
import { AdminHeading, AdminTabs, ButtonLink, Callout, Card, Chip, Count, EmptyState, Explain, FilterPills, IconTile, ListToolbar, LoadError, Monogram, MoreLink, Pagination, STATUS_TONE, buttonClass, timeAgo } from '@/components/admin/ui';
import { readFrom, withFrom } from '@/lib/admin/trail';
import { AdminApiError, ProgrammeSorts, ReviewStatus, getDataGaps, getInstitutionDetail, latestEpanduanRun, latestProspectusRun, listInstitutionProgrammes, listNecFields, listProgrammes, listSpecialRequirements, type DataGapsAnswer, type InstitutionDetail } from '@/lib/admin/api';
import { publishList } from '@/lib/admin/publish-list';
import { fixHref, notFetched } from '@/lib/admin/data-gaps';
import { compareFound } from '@/lib/admin/epanduan-import';
import { listParamEntries, readListParams, type ListParams } from '@/lib/admin/list-params';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

const TABS = ['ringkasan', 'program', 'import', 'data', 'tetapan'] as const;
type Tab = (typeof TABS)[number];
type Props = PageProps<'/[lang]/admin/institusi/[id]'>;
type Sort = (typeof ProgrammeSorts)[number];
/** Rows of "needs action" shown before the rest is unfolded. */
const SHOWN_TODO = 10;
const TAB_ICON: Record<Tab, AdminIconName> = { ringkasan: 'dashboard', program: 'programme', import: 'rotate', data: 'pulse', tetapan: 'sliders' };

/**
 * An institution's profile, the home of its data: summary, programmes (added by hand now, found from its sources
 * later), official sources, and settings with the delete.
 */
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
  // The sources now live in Settings; their old address still opens them.
  const tab: Tab = sp.tab === 'sumber' ? 'tetapan' : (TABS.find((x) => x === sp.tab) ?? 'ringkasan');
  const list = readListParams<Sort>(sp, ProgrammeSorts, 'name');
  const query = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim().slice(0, 100) ?? '';
  const status = ReviewStatus.safeParse(Array.isArray(sp.status) ? sp.status[0] : sp.status).data;
  const from = readFrom(sp.dari, locale);
  const t = dict.admin;
  const i = t.institutions;

  let institution: InstitutionDetail;
  let programmes;
  let publish;
  try {
    const token = (await getAccessToken())!;
    [institution, programmes] = await Promise.all([
      getInstitutionDetail(token, id),
      tab === 'program' ? listProgrammes(token, { institutionId: id, query, status, sort: list.sort, direction: list.direction, page: list.page, pageSize: list.pageSize }) : null,
    ]);
    if (programmes) publish = await publishList(token, programmes.items, { query, institutionId: id, status });
  } catch (err) {
    if (err instanceof AdminApiError && err.status === 404) notFound();
    return <LoadError text={t.errors.generic} />;
  }
  const base = `/${locale}/admin/institusi/${id}`;
  const types: Record<string, string> = i.types;
  const tabLabel: Record<Tab, string> = { ringkasan: i.tabs.summary, program: i.tabs.programmes, import: i.tabs.import, data: i.tabs.data, tetapan: i.tabs.settings };
  const tabCount: Partial<Record<Tab, number>> = { program: institution.programmes };
  /** A tab's address; `dari` stays so the breadcrumb still returns to the list the admin came from. */
  const tabHref = (key: Tab, extra: Array<[string, string]> = []) => {
    const qs = new URLSearchParams([...(key === 'ringkasan' ? [] : [['tab', key] as [string, string]]), ...extra, ...(from ? [['dari', from] as [string, string]] : [])]).toString();
    return qs ? `${base}?${qs}` : base;
  };
  /** The programme tab's address with a search, filter, sort or page; the defaults are left out. */
  const programmeHref = (p: ListParams<Sort>, change: { q?: string; status?: string } = {}) => {
    const q = 'q' in change ? change.q : query;
    const st = 'status' in change ? change.status : status;
    return tabHref('program', [...(q ? [['q', q] as [string, string]] : []), ...(st ? [['status', st] as [string, string]] : []), ...listParamEntries(p, 'name')]);
  };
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
        intro={[types[institution.type] ?? institution.type, institution.state].filter(Boolean).join(' · ')}
        actions={
          <ButtonLink href={`/${locale}/admin/program/baharu?institusi=${id}`} primary icon="plus">
            {i.addHere}
          </ButtonLink>
        }
      />
      <AdminTabs label={institution.name} items={TABS.map((key) => ({ href: tabHref(key), label: tabLabel[key], icon: TAB_ICON[key], current: key === tab, count: tabCount[key] }))} />

      {tab === 'ringkasan' && <Summary locale={locale} dict={dict} institution={institution} here={here} tabHref={tabHref} />}
      {tab === 'program' && programmes && publish && (
        <>
          <ListToolbar
            action={base}
            query={query}
            placeholder={t.programmes.searchHere}
            keep={[['tab', 'program'], ...(status ? [['status', status] as [string, string]] : []), ...(from ? [['dari', from] as [string, string]] : []), ...listParamEntries({ ...list, page: 1 }, 'name')]}
          >
            <FilterSelect
              label={t.programmes.columns.status}
              value={status ?? ''}
              options={[
                { value: '', label: t.programmes.allStatus, href: programmeHref({ ...list, page: 1 }, { status: undefined }) },
                ...ReviewStatus.options.map((s) => ({ value: s, label: t.status[s], href: programmeHref({ ...list, page: 1 }, { status: s }) })),
              ]}
            />
          </ListToolbar>
          {/* Another filter starts a new selection; another page keeps it. */}
          <PublishSelection key={`${status}|${query}`} locale={locale} filters={{ institutionId: id, status, q: query }} page={publish.page} total={publish.total} t={t.programmes.publish} errors={t.errors}>
          <div className="flex flex-col gap-3">
            <ProgrammeTable
              holds={publish.holds}
              rows={programmes.items}
              locale={locale}
              dict={dict}
              now={new Date().getTime()}
              from={here}
              showInstitution={false}
              empty={query || status ? t.programmes.noMatches : i.noProgrammesYet}
              sort={{ sort: list.sort, direction: list.direction, href: (sort, direction) => programmeHref({ ...list, sort, direction, page: 1 }) }}
            />
            <Pagination page={programmes.page} pageSize={programmes.pageSize} total={programmes.total} href={(page) => programmeHref({ ...list, page })} sizeHref={(pageSize) => programmeHref({ ...list, pageSize, page: 1 })} t={t.pagination} />
          </div>
          </PublishSelection>
        </>
      )}
      {tab === 'import' && (
        <>
          <FilterPills
            label={i.tabs.import}
            items={[
              { href: tabHref('import'), label: i.import.title, current: sp.jenis !== 'pdf' },
              { href: tabHref('import', [['jenis', 'pdf']]), label: i.import.pdf, current: sp.jenis === 'pdf' },
            ]}
          />
          {sp.jenis === 'pdf' ? <ProspectusCard locale={locale} dict={dict} institutionId={institution.id} /> : <ImportTab locale={locale} dict={dict} institution={institution} />}
        </>
      )}
      {tab === 'data' && <DataTab locale={locale} dict={dict} institution={institution} />}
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
async function Summary({ locale, dict, institution, here, tabHref }: { locale: Locale; dict: Dictionary; institution: InstitutionDetail; here: string; tabHref: (key: Tab) => string }) {
  const t = dict.admin;
  const s = t.institutions.summary;
  const i = t.institutions;
  const types: Record<string, string> = i.types;
  const programmesTab = (status?: string) => tabHref('program') + (status ? `&status=${status}` : '');

  let gaps, changes, draft, run;
  try {
    const token = (await getAccessToken())!;
    const few = { institutionId: institution.id, sort: 'updated' as const, direction: 'desc' as const, page: 1, pageSize: 5 };
    [gaps, changes, draft, run] = await Promise.all([
      // Published programmes of this institution with missing data, merit (not in the ePanduan fetch) included.
      getDataGaps(token).then((g) => g.items.filter((r) => r.institutionId === institution.id && r.gaps.length > 0)),
      listProgrammes(token, { ...few, withChanges: true }),
      listProgrammes(token, { ...few, status: 'draft' }),
      institution.epanduanCode ? latestEpanduanRun(token, institution.epanduanCode).then((r) => r.run).catch(() => null) : Promise.resolve(null),
    ]);
  } catch {
    return <LoadError text={t.errors.generic} />;
  }
  const now = new Date().getTime();
  const parts = [
    { label: t.status.published, value: institution.published, tone: STATUS_TONE.published, href: programmesTab('published') },
    { label: t.status.draft, value: institution.open, tone: STATUS_TONE.draft, href: programmesTab('draft') },
    ...(institution.archived ? [{ label: t.status.archived, value: institution.archived, tone: STATUS_TONE.archived, href: programmesTab('archived') }] : []),
  ];
  const groups = [
    { title: s.drafts, icon: 'pencil' as const, tone: 'info' as const, rows: draft.items, total: draft.total, href: programmesTab('draft') },
    { title: s.changes, icon: 'eyeOff' as const, tone: 'warn' as const, rows: changes.items, total: changes.total, href: programmesTab('published') },
  ].filter((g) => g.total > 0);
  const admin = `/${locale}/admin`;
  const dash = <span className="text-muted">—</span>;
  const facts: Array<[string, ReactNode]> = [
    [i.type, types[institution.type] ?? institution.type],
    [i.state, institution.state ?? dash],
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
    [i.epanduanCode, institution.epanduanCode ?? dash],
  ];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        {institution.programmes + institution.archived > 0 && (
          <Card title={i.tabs.programmes} action={<span className="text-sm text-muted">{format(t.home.publishedOf, { published: institution.published, total: institution.programmes })}</span>}>
            <StackBar thick label={i.tabs.programmes} parts={parts} />
            <PartsLegend parts={parts} />
          </Card>
        )}
        {gaps.length > 0 && <Gaps rows={gaps} t={t} admin={admin} here={here} />}
        {groups.length === 0 ? (
          gaps.length === 0 && (
            <EmptyState done={institution.programmes > 0} icon={institution.programmes === 0 ? 'programme' : undefined} text={institution.programmes === 0 ? s.nothingYet : s.allDone} action={institution.programmes === 0 ? <ButtonLink href={tabHref('import')} icon="rotate">{t.home.importAction}</ButtonLink> : undefined} />
          )
        ) : (
          <Card flush title={s.todo}>
            {groups.map((g) => (
              <div key={g.title} className="border-t border-[#edf0f5] px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5 pb-1">
                  <IconTile icon={g.icon} tone={g.tone} size="sm" />
                  <h3 className="flex-1 text-sm font-semibold">
                    {g.title} <span className="font-normal tabular-nums text-muted">{g.total}</span>
                  </h3>
                  {g.total > g.rows.length && <MoreLink href={g.href}>{format(s.viewAll, { count: g.total })}</MoreLink>}
                </div>
                <ul className="sm:pl-[42px]">
                  {g.rows.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 text-sm">
                      <Link href={withFrom(`/${locale}/admin/program/${p.id}`, here)} className="min-w-0 truncate py-1.5 hover:underline">
                        {p.name}
                      </Link>
                      <span className="flex-none text-[13px] tabular-nums text-muted">{timeAgo(p.updatedAt, now, t)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Card>
        )}
        {institution.epanduanCode && institution.programmes > 0 && <RereadRequirements locale={locale} t={t.dataGaps.reread} errors={t.errors} institutionId={institution.id} />}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Card title={s.lastImport} icon="rotate" action={<MoreLink href={tabHref('import')}>{s.openImport}</MoreLink>}>
          <p className="text-sm">
            {!institution.epanduanCode
              ? s.noCode
              : !run
                ? s.neverImported
                : run.status === 'running'
                  ? s.importRunning
                  : run.status === 'failed'
                    ? format(s.importFailed, { when: timeAgo(run.finishedAt ?? run.startedAt, now, t) })
                    : format(s.importDone, { found: run.found, when: timeAgo(run.finishedAt ?? run.startedAt, now, t) })}
          </p>
        </Card>
        <Card title={s.about} icon="building" action={<MoreLink href={tabHref('tetapan')}>{s.edit}</MoreLink>}>
          <dl className="flex flex-col">
            {facts.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
                <dt className="flex-none text-muted">{label}</dt>
                <dd className="min-w-0 text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card title={i.tabs.sources} icon="link" action={<MoreLink href={tabHref('tetapan')}>{institution.sources.length ? s.manage : s.add}</MoreLink>}>
          {institution.sources.length === 0 ? (
            <p className="text-sm text-muted">{s.noSources}</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {institution.sources.slice(0, 4).map((src) => (
                <li key={src.id} className="truncate">
                  <a href={src.url} target="_blank" rel="noreferrer" className="text-info hover:underline">
                    {src.label ?? src.url.replace(/^https?:\/\//, '')}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/** "Import ePanduan": the latest read of this institution's programmes on ePanduan, compared with the catalogue. */
/** Programmes read from the institution's own prospectus PDF by the local AI model, each with its quote. */
async function ProspectusCard({ locale, dict, institutionId }: { locale: Locale; dict: Dictionary; institutionId: string }) {
  const t = dict.admin.institutions.prospectus;
  const token = (await getAccessToken())!;
  const [run, programmes] = await Promise.all([latestProspectusRun(token, institutionId).catch(() => null), listProgrammes(token, { institutionId, pageSize: 100 }).catch(() => null)]);
  return (
    <Card title={t.title} icon="draft" action={<Explain label={dict.admin.institutions.import.how}>{t.intro}</Explain>}>
      <ProspectusPanel
        locale={locale}
        institutionId={institutionId}
        run={run}
        existing={(programmes?.items ?? []).map((p) => p.name.replace(/\s+/g, ' ').trim().toLowerCase())}
        levels={dict.levels as Record<string, string>}
        t={t}
      />
    </Card>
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

/**
 * How complete the institution's catalogue data is: every route of every programme with a requirement published,
 * a draft or missing, and whether its Syarat Khas has been read; the bulk fixes; and the programmes still to see to.
 */
async function DataTab({ locale, dict, institution }: { locale: Locale; dict: Dictionary; institution: InstitutionDetail }) {
  const t = dict.admin.institutions.data;
  let report;
  try {
    report = await loadCatalogueData((await getAccessToken())!, institution.id);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const routes: Record<string, string> = dict.requirements.routes;
  const pendingSpecial = report.slots.filter((s) => s.special === 'pending').length;
  const todo = report.slots.filter((s) => s.issues.length > 0 || s.state === 'draft');
  const total = report.slots.length;
  const parts = [
    { label: t.states.published, value: report.states.published, tone: 'ok' as const },
    { label: t.states.draft, value: report.states.draft, tone: 'idle' as const },
    { label: t.states.missing, value: report.states.missing, tone: 'warn' as const },
  ];
  const row = (s: (typeof todo)[number]) => (
    <li key={`${s.programId}|${s.route}|${s.category}`} className="flex flex-col gap-1.5 border-t border-[#edf0f5] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <Link href={`/${locale}/admin/program/${s.programId}?tab=syarat`} className="min-w-0 text-sm hover:underline">
        <span className="font-semibold">{s.programmeName}</span>
        <span className="text-muted"> · {routes[s.route] ?? s.route}</span>
      </Link>
      <span className="flex shrink-0 flex-wrap gap-1.5">
        {s.issues.map((x) => (
          <Chip key={x} tone={x === 'special_failed' ? 'bad' : 'warn'}>
            {t.labels[x]}
          </Chip>
        ))}
        {s.state === 'draft' && <Chip tone="idle">{t.labels.draft}</Chip>}
      </span>
    </li>
  );
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <Card title={t.title} action={<span className="text-sm text-muted">{format(t.intro, { total, published: report.states.published })}</span>}>
          <StackBar thick label={t.title} parts={parts} />
          <PartsLegend parts={parts} />
          {pendingSpecial > 0 && (
            <Callout tone="info" icon="spinner">
              {format(t.reading, { count: pendingSpecial })}
            </Callout>
          )}
          {report.withoutEpanduan > 0 && <p className="text-[13px] text-muted">{format(t.withoutEpanduan, { count: report.withoutEpanduan })}</p>}
        </Card>
        {todo.length === 0 ? (
          <EmptyState done text={t.allDone} />
        ) : (
          <Card flush title={t.listTitle} action={<Count n={todo.length} alert />}>
            <ul>{todo.slice(0, SHOWN_TODO).map(row)}</ul>
            {todo.length > SHOWN_TODO && (
              <details className="group">
                <summary className="flex h-11 cursor-pointer list-none items-center justify-center gap-1.5 border-t border-[#edf0f5] text-[13px] font-semibold text-info hover:bg-bg group-open:hidden">
                  {format(t.showAll, { n: todo.length - SHOWN_TODO })}
                  <AdminIcon name="chevronDown" size={14} />
                </summary>
                <ul>{todo.slice(SHOWN_TODO).map(row)}</ul>
              </details>
            )}
          </Card>
        )}
      </div>
      <Card title={t.fixTitle} icon="listChecks">
        <CatalogueDataActions
          locale={locale}
          institutionId={institution.id}
          counts={{ read_special: report.issues.special_failed + report.issues.special_unread, create_drafts: report.issues.missing, add_special: report.issues.without_special }}
          t={t}
          errors={dict.admin.errors}
        />
      </Card>
    </div>
  );
}

/** Published programmes of this institution missing data students need, each with a button to the page that fills it. */
function Gaps({ rows, t, admin, here }: { rows: DataGapsAnswer['items']; t: Dictionary['admin']; admin: string; here: string }) {
  const g = t.dataGaps;
  const row = (r: DataGapsAnswer['items'][number]) => {
    const shown = r.gaps;
    const fix = fixHref(shown[0]!, r.programmeId, admin);
    return (
      <li key={r.programmeId} className="flex items-center gap-3 border-t border-[#edf0f5] px-4 py-2.5 first:border-t-0 sm:px-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link href={withFrom(`${admin}/program/${r.programmeId}`, here)} className="truncate text-sm hover:underline">
            {r.programmeName}
          </Link>
          <span className="flex flex-wrap gap-1.5">
            {shown.map((gap) => (
              <Chip key={gap} tone={notFetched(gap) ? 'info' : 'warn'} icon={notFetched(gap) ? 'info' : undefined} title={g.why[gap]}>
                {notFetched(gap) ? format(g.notFetched, { gap: g.gaps[gap] }) : g.gaps[gap]}
              </Chip>
            ))}
          </span>
        </div>
        <Link href={withFrom(fix, here)} className={`${buttonClass('secondary', 'sm')} shrink-0`}>
          {g.fix}
        </Link>
      </li>
    );
  };
  return (
    <Card flush title={g.title} icon="alert" action={<Count n={rows.length} alert />}>
      {rows.some((r) => r.gaps.some(notFetched)) && <p className="border-b border-[#edf0f5] px-4 pb-3 text-[13px] text-muted sm:px-5">{g.notFetchedNote}</p>}
      <ul>{rows.slice(0, SHOWN_TODO).map(row)}</ul>
      {rows.length > SHOWN_TODO && (
        <details className="group">
          <summary className="flex h-11 cursor-pointer list-none items-center justify-center gap-1.5 border-t border-[#edf0f5] text-[13px] font-semibold text-info hover:bg-bg group-open:hidden">
            {format(t.institutions.data.showAll, { n: rows.length - SHOWN_TODO })}
            <AdminIcon name="chevronDown" size={14} />
          </summary>
          <ul className="border-t border-[#edf0f5]">{rows.slice(SHOWN_TODO).map(row)}</ul>
        </details>
      )}
    </Card>
  );
}
