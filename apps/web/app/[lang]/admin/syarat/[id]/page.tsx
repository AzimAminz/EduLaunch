import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { z } from 'zod';
import { FreshOnNavigate } from '@/components/admin/fresh';
import { RequirementEditor } from '@/components/admin/requirement-editor';
import { RequirementLinesView } from '@/components/admin/requirement-lines-view';
import { CopyRequirement } from '@/components/admin/copy-requirement';
import { NewVersionButton } from '@/components/admin/new-version-button';
import { readFrom, trail, withFrom } from '@/lib/admin/trail';
import { AdminIcon } from '@/components/admin/icons';
import { TranslationsWaiting, Wording } from '@/components/admin/wording';
import { AdminHeading, Callout, Card, LoadError, StatusChip, buttonClass, who } from '@/components/admin/ui';
import { AdminApiError, getProgrammeDetail, getProgrammeTexts, getRequirementDetail, listFoundProgrammes, listInstitutionProgrammes, listSpecialRequirements, type AdminRule, type RequirementDetail } from '@/lib/admin/api';
import { groupCategories } from '@/lib/admin/epanduan-text';
import { wordingIn } from '@/lib/admin/wording';
import { linesFromRules } from '@/lib/admin/requirement-form';
import { getReferenceData, localName, localNec } from '@/lib/catalogue/api';
import { describeRequirement, type RequirementItem } from '@/lib/catalogue/requirements';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

/**
 * One requirement version. A draft opens in the wizard, where it is checked and published; a published or old version
 * is read only.
 */
export default async function RequirementPage({ params, searchParams }: PageProps<'/[lang]/admin/syarat/[id]'>) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      {/* The record id is only known at request time. */}
      <Requirement locale={lang} dict={dict} params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Requirement({ locale, dict, params, searchParams }: {
  locale: Locale;
  dict: Dictionary;
  params: PageProps<'/[lang]/admin/syarat/[id]'>['params'];
  searchParams: PageProps<'/[lang]/admin/syarat/[id]'>['searchParams'];
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  // A malformed link is treated like a record that does not exist.
  if (!z.uuid().safeParse(id).success) notFound();
  const account = await requireRole(locale, 'admin');
  const t = dict.admin;
  let req: RequirementDetail;
  let reference;
  try {
    [req, reference] = await Promise.all([getRequirementDetail((await getAccessToken())!, id), getReferenceData()]);
  } catch (err) {
    if (err instanceof AdminApiError && (err.status === 404 || err.status === 400)) notFound();
    return <LoadError text={t.errors.generic} />;
  }
  const routes: Record<string, string> = dict.requirements.routes;
  const route = routes[req.entryRoute] ?? req.entryRoute;
  const me = account.id;
  const editing = req.status === 'draft';
  const meta = format(t.requirement.meta, { institution: req.institutionName ?? '—', route, version: req.versionNo });
  // Back up through the programme (on its requirements tab) to the list the admin started from.
  const from = readFrom(sp.dari, locale);
  const fromInstitution = from?.split('?')[0]!.match(/\/admin\/institusi\/([0-9a-f-]{36})$/)?.[1];
  const crumbs = [
    ...trail({
      locale,
      from,
      labels: { home: t.nav.home, institutions: t.nav.institutions, programmes: t.nav.programmes },
      institution: fromInstitution ? { id: fromInstitution, name: req.institutionName ?? '' } : null,
    }),
    { label: req.programmeName, href: withFrom(`/${locale}/admin/program/${req.programmeId}?tab=syarat`, from) },
  ];
  const subjectNames = new Map(reference.subjects.map((s) => [s.id, localName(s, locale)]));

  // Only the sentences and headings of this version.
  const own = new Set(req.rules.flatMap((r) => [r.officialText, r.section]));
  const texts = (await getProgrammeTexts((await getAccessToken())!, req.programmeId).catch(() => [])).filter((x) => own.has(x.source));

  const heading = (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <StatusChip status={req.status} t={t} />
      <span>{meta}</span>
      {!editing && <span>· {format(t.programme.preparedBy, { who: who(req.preparedBy, me, t) })}</span>}
    </span>
  );

  if (editing) {
    // The editor switches between the two languages itself (the sentences and their translations).
    const other: Locale = locale === 'ms' ? 'en' : 'ms';
    const [epanduan, otherDict] = await Promise.all([epanduanFor(req), getDictionary(other)]);
    return (
      <>
        <AdminHeading crumbs={crumbs} current={route} title={req.programmeName} intro={heading} />
        {/* Checking a new version starts with what is different from the one students see. */}
        {req.previous && req.rules.length > 0 && (
          <details className="group rounded-[14px] border border-line bg-white">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-[14px] px-4 text-[15px] font-semibold hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 sm:px-5 [&::-webkit-details-marker]:hidden">
              <AdminIcon name="chevronRight" size={15} className="transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none" />
              {t.requirement.review.changed}
            </summary>
            <div className="border-t border-line">
              <Comparison req={req} dict={dict} subjectNames={subjectNames} />
            </div>
          </details>
        )}
      <FreshOnNavigate>
          <RequirementEditor
            // A newer saved version (after a save elsewhere) starts the editor again from what is stored.
            key={req.updatedAt.getTime()}
            locale={locale}
            id={req.id}
            programmeId={req.programmeId}
            entryRoute={req.entryRoute}
            initial={{ sourceUrl: req.sourceUrl ?? '', sourceCategory: req.sourceCategory, lines: linesFromRules(req.rules) }}
            epanduan={epanduan}
            autoFill={typeof sp.isi === 'string' ? sp.isi : null}
            copied={sp.disalin === '1' ? 'copy' : sp.disalin === 'epanduan' ? 'epanduan' : sp.disalin === 'gagal' ? 'failed' : null}
            subjects={reference.subjects.map((s) => ({ id: s.id, label: localName(s, locale), qualification: s.qualification, keywords: [s.name, s.nameEn ?? '', ...s.aliases].filter(Boolean) }))}
            necFields={localNec(reference.necFields, locale)}
            dict={{ admin: t, requirements: dict.requirements, directory: dict.directory }}
            texts={texts}
            inOther={{
              dict: { admin: otherDict.admin, requirements: otherDict.requirements, directory: otherDict.directory },
              subjectNames: Object.fromEntries(reference.subjects.map((s) => [s.id, localName(s, other)])),
              necFields: localNec(reference.necFields, other),
            }}
          />
        </FreshOnNavigate>
      </>
    );
  }

  const note = req.status === 'published' ? t.requirement.notes.published : t.requirement.notes.archived;
  // Read in the language chosen in the sidebar.
  const shown = locale;
  const shownDict = dict;
  const byText = new Map(texts.map((x) => [x.source, x]));
  const lines = (
    <Card title={t.requirement.review.lines} icon="listChecks">
      <TranslationsWaiting waiting={texts.filter((x) => x.waiting).length} t={t.programme.languages} />
      <RequirementLinesView
        rules={req.rules}
        subjectNames={new Map(reference.subjects.map((s) => [s.id, localName(s, shown)]))}
        necName={necNameOf(localNec(reference.necFields, locale))}
        word={(source) => <Wording key={source} locale={locale} source={source} text={byText.get(source)} shown={shown} t={t.programme.languages} />}
        heading={(text) => wordingIn(byText.get(text), text, shown)}
        t={shownDict.admin.requirement}
      />
    </Card>
  );
  return (
    <>
      <AdminHeading
        crumbs={crumbs}
        current={route}
        title={req.programmeName}
        intro={heading}
        actions={
          req.status === 'published' && (
            <NewVersionButton locale={locale} programId={req.programmeId} entryRoute={req.entryRoute} sourceCategory={req.sourceCategory} label={t.programme.requirements.newVersion} errors={t.errors} primary />
          )
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          {lines}
          {req.status === 'published' && (
            <details className="group rounded-[14px] border border-line bg-white">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-[14px] px-4 text-[15px] font-semibold hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 sm:px-5 [&::-webkit-details-marker]:hidden">
                <AdminIcon name="chevronRight" size={15} className="transition-transform duration-150 group-open:rotate-90 motion-reduce:transition-none" />
                {t.requirement.copy.title}
              </summary>
              <div className="flex flex-col gap-4 border-t border-line p-4 sm:p-5">
                <p className="text-sm text-muted">{t.requirement.copy.intro}</p>
                <CopyRequirement locale={locale} id={req.id} programmes={await otherProgrammes(req.programmeId)} hasGeneral={req.rules.some((r) => r.part === 'general')} t={t.requirement.copy} errors={t.errors} />
              </div>
            </details>
          )}
        </div>
        <aside className="flex min-w-0 flex-col gap-4 max-xl:order-first xl:sticky xl:top-6">
          <Callout tone={req.status === 'published' ? 'ok' : 'idle'}>{note}</Callout>
          <Card title={t.requirement.review.source} icon="external">
            {req.sourceUrl ? (
              <a href={req.sourceUrl} target="_blank" rel="noreferrer" title={req.sourceUrl} className={`${buttonClass('secondary')} min-w-0`}>
                <AdminIcon name="external" size={16} className="shrink-0" />
                <span className="truncate">{req.sourceUrl.replace(/^https?:\/\//, '').split('/')[0]}</span>
              </a>
            ) : (
              <Callout tone="bad">{t.requirement.source.missing}</Callout>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}

/**
 * "What changed?": the published version and this one side by side in a table, a row per requirement. Rows with the
 * same title and a different detail are shown as changed; new and removed ones have an empty side. Unchanged rows
 * come last, quieter.
 */
function Comparison({ req, dict, subjectNames }: { req: RequirementDetail; dict: Dictionary; subjectNames: ReadonlyMap<string, string> }) {
  const t = dict.admin.requirement.review;
  const describe = (rules: AdminRule[]) =>
    describeRequirement(
      { requirementId: req.id, programId: req.programmeId, entryRoute: req.entryRoute, versionNo: req.versionNo, sourceCategory: req.sourceCategory, rules: rules.map((r, i) => ({ ...r, id: `${i}` })) },
      subjectNames,
      dict.requirements,
    ).items;
  const next = describe(req.rules);
  const before = req.previous ? describe(req.previous.rules) : null;

  if (!before)
    return (
      <div className="p-4 sm:p-5">
        <Callout tone="info">{t.nothingPublished}</Callout>
      </div>
    );
  const rows = compareItems(before, next);
  const changes = rows.filter((r) => r.kind !== 'same');
  const look = { added: 'bg-ok-soft text-ok-ink', removed: 'bg-bad-soft text-bad-ink', edited: 'bg-warn-soft text-warn-ink', same: 'bg-idle-soft text-idle-ink' } as const;
  const cell = (item: RequirementItem | null, struck = false) =>
    item ? (
      <>
        <p className={`break-words text-sm font-semibold ${struck ? 'line-through decoration-bad/40' : ''}`}>{item.title}</p>
        <p className="break-words text-[13px] text-muted">{item.detail}</p>
      </>
    ) : (
      <span className="text-muted">—</span>
    );

  return (
    // Inside the "What changed?" fold, which already carries the title.
    <div className="flex flex-col gap-3 p-4 sm:p-5">
      {changes.length === 0 && <p className="text-sm text-muted">{t.noChange}</p>}
      <div className="overflow-x-auto rounded-[12px] border border-line">
        <table className="w-full min-w-[640px] table-fixed border-collapse text-left">
          <thead className="bg-bg text-[12px] font-semibold uppercase tracking-wide text-muted">
            <tr>
              <th scope="col" className="w-[110px] px-4 py-2.5">{t.status}</th>
              <th scope="col" className="px-4 py-2.5">{format(t.before, { n: req.previous!.versionNo })}</th>
              <th scope="col" className="px-4 py-2.5">{format(t.after, { n: req.versionNo })}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className={`border-t border-line align-top ${row.kind === 'same' ? 'opacity-70' : ''}`}>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${look[row.kind]}`}>{row.kind === 'added' ? t.added : row.kind === 'removed' ? t.removed : row.kind === 'edited' ? t.edited : t.same}</span>
                </td>
                <td className="px-4 py-3">{cell(row.before, row.kind === 'removed')}</td>
                <td className="px-4 py-3">{cell(row.after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type CompareRow = { kind: 'added' | 'removed' | 'edited' | 'same'; before: RequirementItem | null; after: RequirementItem | null };

/** Pairs the two versions' requirements: the same text is unchanged, the same title with another detail is changed. */
function compareItems(before: RequirementItem[], after: RequirementItem[]): CompareRow[] {
  const key = (i: RequirementItem) => `${i.title}|${i.detail}`;
  const left = [...before];
  const take = (match: (i: RequirementItem) => boolean) => {
    const at = left.findIndex(match);
    return at < 0 ? null : left.splice(at, 1)[0]!;
  };
  const same: CompareRow[] = [];
  const pending: RequirementItem[] = [];
  for (const item of after) {
    const old = take((x) => key(x) === key(item));
    if (old) same.push({ kind: 'same', before: old, after: item });
    else pending.push(item);
  }
  const changed: CompareRow[] = pending.map((item) => {
    const old = take((x) => x.title === item.title);
    return old ? { kind: 'edited', before: old, after: item } : { kind: 'added', before: null, after: item };
  });
  const removed: CompareRow[] = left.map((x) => ({ kind: 'removed', before: x, after: null }));
  return [...changed, ...removed, ...same];
}

/**
 * What ePanduan lists for this requirement's category (or, without one, every category of its route): Syarat Am and
 * Syarat Khas for the editor's source tab. Optional help: without a programme code or the content service the editor works as before.
 */
async function epanduanFor(req: RequirementDetail) {
  try {
    const token = (await getAccessToken())!;
    const programme = await getProgrammeDetail(token, req.programmeId);
    if (!programme.programCode) return null;
    const [[found], special] = await Promise.all([listFoundProgrammes(token, [programme.programCode]), listSpecialRequirements(token, [programme.programCode])]);
    const categories = found?.categories.filter((c) => c.route === req.entryRoute) ?? [];
    if (!categories.length) return null;
    // Only the text of the category this requirement is for (and those with the same text), when it has one.
    const all = groupCategories(categories, special);
    const own = all.filter((g) => g.categories.some((c) => `${c.jenprog}:${c.category}` === req.sourceCategory));
    const groups = own.length ? own : all;
    return {
      groups,
      sourceUrls: groups.map((g) => `https://online.mohe.gov.my/epanduan/ProgramPengajian/kategoriCalon/${g.categories[0]!.category}?jenprog=${g.categories[0]!.jenprog}`),
    };
  } catch {
    return null;
  }
}

/** "0613 Computer Science" for an NEC code (the code alone when it is not in the list). */
function necNameOf(fields: Array<{ code: string; name: string }>) {
  const names = new Map(fields.map((f) => [f.code, f.name]));
  return (code: string) => (names.has(code) ? `${code} ${names.get(code)}` : code);
}

/** The other programmes of this programme's institution, for "use for other programmes" (none when unknown). */
async function otherProgrammes(programmeId: string): Promise<Array<{ id: string; name: string }>> {
  try {
    const token = (await getAccessToken())!;
    const programme = await getProgrammeDetail(token, programmeId);
    if (!programme.institutionId) return [];
    const all = await listInstitutionProgrammes(token, programme.institutionId);
    return all.filter((p) => p.id !== programmeId).map((p) => ({ id: p.id, name: p.programCode ? `${p.programCode} · ${p.name}` : p.name }));
  } catch {
    return [];
  }
}
