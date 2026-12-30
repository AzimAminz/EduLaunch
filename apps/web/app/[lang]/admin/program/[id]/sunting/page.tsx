import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { lang as rootLang } from 'next/root-params';
import { z } from 'zod';
import { FreshOnNavigate } from '@/components/admin/fresh';
import { ProgrammeForm } from '@/components/admin/programme-form';
import { AdminHeading, ButtonLink, Callout, LoadError } from '@/components/admin/ui';
import { AdminApiError, getProgrammeDetail, getProgrammeTexts, listInstitutions, listNecFields, type ProgrammeDetail } from '@/lib/admin/api';
import { necOptions } from '@/lib/admin/nec';
import { formWords } from '@/lib/admin/form-words';
import { programmeWorkflow } from '@/lib/admin/programme-workflow';
import { fieldName, getReferenceData } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { readFrom, trail, withFrom } from '@/lib/admin/trail';
import { PageSkeleton } from '@/components/ui/skeleton';

type Props = PageProps<'/[lang]/admin/program/[id]/sunting'>;

/**
 * Edit a programme. A draft is changed directly; a published programme keeps its current version for
 * students until the change is published (here at once, or later from its page). Saving returns to the programme page.
 */
export default async function EditProgrammePage({ params, searchParams }: Props) {
  const lang = await rootLang();
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      {/* The programme id is only known at request time. */}
      <Edit locale={lang} dict={dict} params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Edit({ locale, dict, params, searchParams }: { locale: Locale; dict: Dictionary; params: Props['params']; searchParams: Props['searchParams'] }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  await requireRole(locale, 'admin');
  const t = dict.admin;
  let programme: ProgrammeDetail;
  let rest;
  try {
    const token = (await getAccessToken())!;
    const [p, ...others] = await Promise.all([getProgrammeDetail(token, id), listInstitutions(token), getReferenceData(), listNecFields(token), getProgrammeTexts(token, id).catch(() => [])]);
    programme = p;
    rest = others;
  } catch (err) {
    if (err instanceof AdminApiError && (err.status === 404 || err.status === 400)) notFound();
    return <LoadError text={t.errors.generic} />;
  }
  const [institutions, reference, nec, texts] = rest;
  const from = readFrom(sp.dari, locale);
  const back = withFrom(`/${locale}/admin/program/${id}`, from);
  const crumbs = [
    ...trail({
      locale,
      from,
      labels: { home: t.nav.home, institutions: t.nav.institutions, programmes: t.nav.programmes },
      institution: programme.institutionId ? { id: programme.institutionId, name: programme.institutionName ?? '' } : null,
    }),
    { label: programme.name, href: back },
  ];
  const heading = <AdminHeading crumbs={crumbs} current={t.programmeForm.editTitle} title={programme.name} intro={programme.status === 'published' ? t.programmeForm.editIntroPublished : t.programmeForm.editIntroDraft} />;

  // Nothing to fill in while it is archived; the programme page says what to do instead.
  if (!programmeWorkflow(programme).canEdit) {
    return (
      <>
        {heading}
        <Callout
          tone="warn"
          action={
            <ButtonLink href={back} size="sm" icon="arrowLeft">
              {t.programmeForm.backToProgramme}
            </ButtonLink>
          }
        >
          {t.programmeForm.locked}
        </Callout>
      </>
    );
  }

  const published = programme.status === 'published';
  const values = { id: programme.id, ...(programme.pendingChanges ?? programme) };
  const own = new Set([values.name, values.fees, values.note, ...(values.careers ?? [])]);
  return (
    <>
      {heading}
            {sp.separa === '1' && (
              <Callout tone="warn" role="status">
                {t.programmeForm.partlySaved}
              </Callout>
            )}
            {/* Every new visit (and every saved change) starts from the stored values; back/forward keeps the draft. */}
            <FreshOnNavigate>
              <ProgrammeForm
                // The form starts from the stored values; after a save it starts again from the new ones.
                key={programme.updatedAt.getTime()}
                locale={locale}
                t={t}
                levels={dict.levels}
                noMatches={dict.directory.noMatches}
                institutions={institutions.map((i) => ({ value: i.id, label: i.name, keywords: i.shortName ? [i.shortName] : [] }))}
                fields={reference.fields.map((f) => ({ value: f.id, label: fieldName(f, locale) })).sort((a, b) => a.label.localeCompare(b.label, locale))}
                necFields={necOptions(nec, locale)}
                mode={published ? 'change' : 'draft'}
                values={values}
                routeNames={dict.requirements.routes}
                inOther={await formWords(locale === 'ms' ? 'en' : 'ms', nec, reference)}
                admission={{ entryRouteRows: programme.entryRouteRows, averageMerit: programme.averageMerit }}
                // Opened from an empty field's "Fill in": the form starts at that field.
                openAt={typeof sp.medan === 'string' ? sp.medan : undefined}
                cancelHref={back}
                texts={texts.filter((x) => own.has(x.source))}
              />
            </FreshOnNavigate>
    </>
  );
}
