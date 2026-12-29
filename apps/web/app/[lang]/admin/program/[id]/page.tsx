import { Suspense, type ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { z } from 'zod';
import { EntryRoutes, EntryRoutesByLevel } from '@edulaunch/contracts';
import { ProgrammeChanges, ProgrammeDetails, type DetailNames } from '@/components/admin/programme-details';
import { ProgrammeWorkflowPanel } from '@/components/admin/programme-workflow-panel';
import { RouteTabs, type CopyTarget, type RouteTab } from '@/components/admin/route-tabs';
import { RequirementLinesView } from '@/components/admin/requirement-lines-view';
import { TranslationsWaiting, Wording } from '@/components/admin/wording';
import { AdminHeading, AdminTabs, ButtonLink, Callout, Card, Chip, LoadError, StatusChip, who } from '@/components/admin/ui';
import { readFrom, trail, withFrom } from '@/lib/admin/trail';
import { AdminApiError, getProgrammeDetail, getProgrammeTexts, getRequirementDetail, listFoundProgrammes, listInstitutions, listNecFields, listSpecialRequirements, type PendingDetails, type ProgrammeDetail, type ProgrammeText } from '@/lib/admin/api';
import { differencesFromEpanduan, draftFromFound, type EpanduanFormField } from '@/lib/admin/epanduan-import';
import { wordingIn } from '@/lib/admin/wording';
import { requirementSlots } from '@/lib/admin/requirement-slots';
import { routesForLevel } from '@/lib/admin/routes-for-level';
import { programmeWorkflow } from '@/lib/admin/programme-workflow';
import { readiness } from '@/lib/admin/readiness';
import { fieldName, getReferenceData, localName, localNec } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

type Props = PageProps<'/[lang]/admin/program/[id]'>;
const TABS = ['maklumat', 'syarat'] as const;
type Tab = (typeof TABS)[number];

/**
 * One programme, read only: where it stands and the next action (status panel), a proposed change next to the
 * current version when there is one, and two tabs: details and entry requirements by route, read in the language chosen in
 * the sidebar, where a translation is corrected on the spot. Editing happens on its
 * own page (`/sunting`).
 */
export default async function AdminProgrammePage({ params, searchParams }: Props) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      {/* The programme id and the tab are only known at request time. */}
      <Programme locale={lang} dict={dict} params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const OPEN = new Set(['draft', 'returned', 'in_review']);

/** The programme's current details in the shape of a proposed change, so both can be shown and compared alike. */
const liveDetails = (p: ProgrammeDetail): PendingDetails => ({
  institutionId: p.institutionId,
  name: p.name,
  studyLevel: p.studyLevel,
  durationSemesters: p.durationSemesters,
  fieldIds: p.fieldIds,
  programCode: p.programCode,
  internalCode: p.internalCode,
  faculty: p.faculty,
  necCode: p.necCode,
  studyMode: p.studyMode,
  campuses: p.campuses,
  hasInterview: p.hasInterview,
  isStem: p.isStem,
  isTvet: p.isTvet,
  bumiputeraOnly: p.bumiputeraOnly,
  jointDegree: p.jointDegree,
  feeder: p.feeder,
  careers: p.careers,
  fees: p.fees,
  note: p.note,
  sourceUrl: p.sourceUrl,
});

async function Programme({ locale, dict, params, searchParams }: { locale: Locale; dict: Dictionary; params: Props['params']; searchParams: Props['searchParams'] }) {
  const { id } = await params;
  // A malformed link is treated like a programme that does not exist.
  if (!z.uuid().safeParse(id).success) notFound();
  const account = await requireRole(locale, 'admin');
  const sp = await searchParams;
  const from = readFrom(sp.dari, locale);
  const tab: Tab = TABS.find((x) => x === sp.tab) ?? 'maklumat';
  // Set by the requirement editor after saving: what was just done.
  const done = sp.selesai === 'draf' ? 'draft' : sp.selesai === 'terbit' ? 'published' : sp.selesai === 'dari-epanduan' ? 'drafted' : null;
  const t = dict.admin;
  // The programme's own words are read in this language; the panel around them stays in the admin's.
  // Read in the language chosen in the sidebar.
  const shown = locale;
  const shownDict = dict;

  let programme: ProgrammeDetail;
  let names: DetailNames;
  // The texts are a help beside the programme: without them the rest of the page still opens.
  let texts: ProgrammeText[];
  try {
    const token = (await getAccessToken())!;
    const [p, reference, nec, institutions, w] = await Promise.all([getProgrammeDetail(token, id), getReferenceData(), listNecFields(token), listInstitutions(token), getProgrammeTexts(token, id).catch(() => [])]);
    programme = p;
    texts = w;
    names = {
      institutions: new Map(institutions.map((i) => [i.id, i.name])),
      fields: new Map(reference.fields.map((f) => [f.id, fieldName(f, shown)])),
      nec: new Map(localNec(nec, shown).map((n) => [n.code, n.name])),
    };
  } catch (err) {
    if (err instanceof AdminApiError && (err.status === 404 || err.status === 400)) notFound();
    return <LoadError text={t.errors.generic} />;
  }

  const me = account.id;
  const workflow = programmeWorkflow(programme);
  const live = liveDetails(programme);
  const base = `/${locale}/admin/program/${id}`;
  const crumbs = trail({
    locale,
    from,
    labels: { home: t.nav.home, institutions: t.nav.institutions, programmes: t.nav.programmes },
    institution: programme.institutionId ? { id: programme.institutionId, name: names.institutions.get(programme.institutionId) ?? programme.institutionName ?? '' } : null,
  });
  const items = readiness(programme);
  const editHref = withFrom(`${base}/sunting`, from);
  const href = (tab: Tab) => withFrom(tab === 'syarat' ? `${base}?tab=syarat` : base, from);
  const requirementsHref = href('syarat');
  const byText = new Map(texts.map((x) => [x.source, x]));
  const word = (source: string, chip = false) => <Wording key={source} locale={locale} source={source} text={byText.get(source)} shown={shown} chip={chip} t={t.programme.languages} />;
  const inTab = texts.filter((x) => (tab === 'syarat') === (x.part === 'sentence' || x.part === 'heading'));
  // The checklist is for a programme on its way to students; a live one is past it.
  const ready =
    workflow.message === 'draft'
      ? items.map((x) => ({
          label: x.key === 'requirements' ? format(t.programme.ready.requirements, { done: x.done!, total: x.total! }) : t.programme.ready[x.key],
          ok: x.ok,
          href: x.key === 'requirements' ? requirementsHref : workflow.canEdit ? editHref : null,
        }))
      : [];
  const routesDone = items.find((x) => x.key === 'requirements')!;

  return (
    <>
      <AdminHeading
        // Back to the list the admin came from (page, sort and filter kept), or to the programme's institution.
        crumbs={crumbs}
        current={programme.programCode ?? undefined}
        title={wordingIn(byText.get(programme.name), programme.name, shown)}
        intro={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <StatusChip status={programme.status} t={t} />
            {programme.pendingStatus && <Chip tone="warn">{t.programmes.changeBadge}</Chip>}
            <span>{[programme.institutionName, dict.levels[programme.studyLevel], programme.programCode].filter(Boolean).join(' · ')}</span>
            {programme.preparedBy && programme.status !== 'published' && <span>· {format(t.programme.preparedBy, { who: who(programme.preparedBy, me, t) })}</span>}
          </span>
        }
      />

      <ProgrammeWorkflowPanel
        locale={locale}
        programmeId={programme.id}
        workflow={workflow}
        ready={ready}
        requirementCount={programme.requirements.length}
        draftRequirements={programme.requirements.filter((r) => r.status === 'draft').length}
        backHref={crumbs[crumbs.length - 1]!.href}
        t={t}
      />

      {done && tab === 'syarat' && (
        <Callout tone="ok" role="status">
          {t.programme.requirements.done[done]}
        </Callout>
      )}
      <AdminTabs
        label={programme.name}
        items={[
          { href: href('maklumat'), label: t.programme.tabs.details, icon: 'info', current: tab === 'maklumat' },
          { href: requirementsHref, label: t.programme.tabs.requirements, icon: 'listChecks', current: tab === 'syarat', count: routesDone.done },
        ]}
      />

      <TranslationsWaiting waiting={inTab.filter((x) => x.waiting).length} t={t.programme.languages} />

      {tab === 'maklumat' ? (
        <>
          {programme.pendingChanges && (
            <ProgrammeChanges live={live} proposed={programme.pendingChanges} dict={dict} names={names} by={who(programme.pendingPreparedBy, me, t)} />
          )}
          {workflow.canEdit && programme.programCode && (
            <Suspense fallback={null}>
              <EpanduanDifferences dict={dict} programme={programme} details={programme.pendingChanges ?? live} editHref={editHref} />
            </Suspense>
          )}
          <Card
            title={t.programme.detailsTitle}
            icon="info"
            action={workflow.actions.includes('edit') && <ButtonLink href={editHref} icon="pencil" size="sm">{t.programme.act.edit}</ButtonLink>}
          >
            <ProgrammeDetails programmeId={programme.id} editHref={workflow.canEdit ? editHref : null} details={live} dict={shownDict} names={names} word={word} admission={{ entryRoutes: programme.entryRoutes, averageMerit: programme.averageMerit }} />
          </Card>
        </>
      ) : (
        <Requirements locale={locale} dict={dict} programme={programme} me={me} from={from} shown={shown} shownDict={shownDict} word={word} heading={(text) => wordingIn(byText.get(text), text, shown)} />
      )}
    </>
  );
}

/**
 * Entry requirements by route (the routes the programme takes from its source, and any with requirements): where
 * each stands, its stored lines, and the ePanduan text it is written from (see RouteTabs).
 */
async function Requirements({ locale, dict, programme, me, from, ...view }: { locale: Locale; dict: Dictionary; programme: ProgrammeDetail; me: string; from: string | null } & InLanguage) {
  const t = dict.admin;
  const r = t.programme.requirements;
  const m = t.institutions.import;
  const routes: Record<string, string> = dict.requirements.routes;
  let found = null;
  let special: Awaited<ReturnType<typeof listSpecialRequirements>> = [];
  if (programme.programCode) {
    try {
      const token = (await getAccessToken())!;
      [[found], special] = await Promise.all([listFoundProgrammes(token, [programme.programCode]), listSpecialRequirements(token, [programme.programCode])]);
    } catch {
      // ePanduan is a help, not part of the programme: without the content service requirements are still added.
      found = null;
    }
  }
  // Only the programme's routes (a removed route's categories are hidden); programmes from before routes were kept show all.
  const kept = new Set(programme.entryRoutes);
  const categories = (found?.categories ?? []).filter((c) => c.route && (kept.size === 0 || kept.has(c.route)));
  const labels = m.categories as Record<string, string>;
  // A tab per requirement: per route (in route order), one per group of ePanduan categories with the same text.
  const slots = requirementSlots(EntryRoutes, categories, special, programme.requirements);
  const lines = await storedLines(slots.map((slot) => targetOf(slot.versions)?.id).filter((x): x is string => !!x), view);
  const tabs: RouteTab[] = slots.map((slot) => {
    const published = slot.versions.find((v) => v.status === 'published');
    const open = slot.versions.find((v) => OPEN.has(v.status));
    const target = targetOf(slot.versions);
    const name = routes[slot.route] ?? slot.route;
    const several = slots.filter((x) => x.route === slot.route).length > 1;
    const detail = !several ? null : slot.categories.length ? slot.categories.map((c) => labels[c] ?? c).join(' · ') : r.ownSlot;
    return {
      key: slot.key,
      route: slot.route,
      // A new version continues the published one, so it takes that version's own category.
      category: published?.sourceCategory ?? slot.category ?? null,
      name,
      detail,
      status: open ? (open.status as RouteTab['status']) : published ? 'published' : null,
      statusText:
        published && open
          ? format(r.tabChange, { version: published.versionNo, status: t.status[open.status].toLowerCase() })
          : open
            ? format(r.tabOpen, { status: t.status[open.status], who: who(open.preparedBy, me, t) })
            : published
              ? format(r.chipPublished, { version: published.versionNo })
              : slot.group
                ? r.readyFromEpanduan
                : r.none,
      href: target ? withFrom(`/${locale}/admin/syarat/${target.id}`, from) : null,
      lines: (target && lines.get(target.id)) ?? null,
      startHref: withFrom(`/${locale}/admin/program/${programme.id}/tambah-syarat?laluan=${slot.route}${slot.category ? `&kategori=${encodeURIComponent(slot.category)}` : ''}`, from),
      groups: slot.group ? [slot.group] : [],
      ready: !!slot.group && slot.versions.length === 0,
      copyFrom: target?.id ?? null,
      removable:
        !published
          ? { draftId: open?.id ?? null, programId: programme.id, entryRoute: slot.route, categories: slot.categories, name: detail ? `${name} (${detail})` : name }
          : null,
    };
  });
  // Where a written requirement can be copied: tabs with nothing written yet, then the other routes (usual for the level first).
  const covered = new Set(slots.map((x) => x.route));
  const usual = (EntryRoutesByLevel[programme.studyLevel] ?? []) as readonly string[];
  const copyTargets: CopyTarget[] = [
    ...slots.flatMap((slot, i) => (slot.versions.length ? [] : [{ value: `${slot.route}|${slot.category ?? ''}`, label: tabs[i]!.detail ? `${tabs[i]!.name} (${tabs[i]!.detail})` : tabs[i]!.name }])),
    ...[...usual, ...routesForLevel(programme.studyLevel).filter((x) => !usual.includes(x))].filter((x) => !covered.has(x)).map((x) => ({ value: `${x}|`, label: routes[x] ?? x })),
  ];
  return (
    <RouteTabs
      locale={locale}
      programId={programme.id}
      tabs={tabs}
      addHref={withFrom(`/${locale}/admin/program/${programme.id}/tambah-syarat`, from)}
      copyTargets={copyTargets}
      noMatches={dict.directory.noMatches}
      t={r}
      m={m}
      moreLabel={t.moreActions}
      errors={t.errors}
    />
  );
}

/** The language the requirements are read in, and how their official sentences are shown in it. */
interface InLanguage {
  shown: Locale;
  shownDict: Dictionary;
  word: (text: string) => ReactNode;
  heading: (text: string) => string;
}

/** The version a route opens: the one in progress, else the published one. */
const targetOf = (versions: ProgrammeDetail['requirements']) => versions.find((v) => OPEN.has(v.status)) ?? versions.find((v) => v.status === 'published');

/** The stored lines of each requirement, ready to show. One that cannot be read is left out (its ePanduan text shows instead). */
async function storedLines(ids: string[], { shown, shownDict, word, heading }: InLanguage): Promise<Map<string, ReactNode>> {
  if (ids.length === 0) return new Map();
  const token = (await getAccessToken())!;
  const [reference, ...details] = await Promise.all([getReferenceData(), ...ids.map((id) => getRequirementDetail(token, id).catch(() => null))]);
  const subjects = new Map(reference.subjects.map((x) => [x.id, localName(x, shown)]));
  const nec = new Map(localNec(reference.necFields, shown).map((x) => [x.code, x.name]));
  const necName = (code: string) => (nec.has(code) ? `${code} ${nec.get(code)}` : code);
  return new Map(details.flatMap((d) => (d?.rules.length ? [[d.id, <RequirementLinesView key={d.id} rules={d.rules} subjectNames={subjects} necName={necName} word={word} heading={heading} t={shownDict.admin.requirement} />] as const] : [])));
}

/**
 * Where the catalogue's details differ from the last ePanduan reading (careers, fees, campuses…), with the way to
 * take ePanduan's values: the edit form shows each difference by its field.
 */
async function EpanduanDifferences({ dict, programme, details, editHref }: { dict: Dictionary; programme: ProgrammeDetail; details: PendingDetails; editHref: string }) {
  let found;
  let nec;
  try {
    const token = (await getAccessToken())!;
    [[found], nec] = await Promise.all([listFoundProgrammes(token, [programme.programCode!]), listNecFields(token)]);
  } catch {
    return null;
  }
  if (!found?.level) return null;
  const draft = draftFromFound(found, new Map(nec.map((n) => [n.code, n.fieldId])));
  const fields = differencesFromEpanduan(details as unknown as Record<EpanduanFormField, unknown>, draft as unknown as Record<EpanduanFormField, unknown>);
  if (fields.length === 0) return null;
  const f = dict.admin.programmeForm;
  const label: Record<EpanduanFormField, string> = {
    name: f.name,
    durationSemesters: f.duration,
    necCode: f.nec,
    studyMode: f.studyMode,
    campuses: f.campuses,
    hasInterview: f.interview,
    bumiputeraOnly: f.bumiputera,
    isStem: f.stem,
    isTvet: f.tvet,
    jointDegree: f.jointDegree,
    feeder: f.feeder,
    careers: f.careers,
    fees: f.fees,
    note: f.note,
  };
  return (
    <Callout
      tone="warn"
      role="status"
      action={
        <ButtonLink href={editHref} size="sm" icon="pencil">
          {f.fill.review}
        </ButtonLink>
      }
    >
      {format(f.fill.summary, { count: fields.length, year: found.year ?? '' })} <span className="font-semibold">{fields.map((k) => label[k]).join(', ')}</span>
    </Callout>
  );
}
