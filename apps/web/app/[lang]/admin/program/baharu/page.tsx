import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { FreshOnNavigate } from '@/components/admin/fresh';
import { ProgrammeForm } from '@/components/admin/programme-form';
import { AdminHeading, LoadError } from '@/components/admin/ui';
import { listInstitutions, listNecFields } from '@/lib/admin/api';
import { necOptions } from '@/lib/admin/nec';
import { formWords } from '@/lib/admin/form-words';
import { fieldName, getReferenceData } from '@/lib/catalogue/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';
import { PageSkeleton } from '@/components/ui/skeleton';

/** "Add a new programme": saved as a draft, or published at once. */
export default async function NewProgrammePage({ params, searchParams }: PageProps<'/[lang]/admin/program/baharu'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      {/* The institution it was started from (?institusi=…) is request-time data. */}
      <NewProgramme locale={lang} dict={dict} searchParams={searchParams} />
    </Suspense>
  );
}

async function NewProgramme({ locale, dict, searchParams }: { locale: Locale; dict: Dictionary; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole(locale, 'admin');
  const sp = await searchParams;
  const asked = sp.institusi;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  // Started from a programme a prospectus PDF lists: its name, level, duration and source fill the form.
  const level = one(sp.tahap);
  const prefill = {
    name: one(sp.nama)?.slice(0, 160),
    studyLevel: level && ['degree', 'foundation', 'diploma', 'certificate'].includes(level) ? level : undefined,
    durationSemesters: z.coerce.number().int().min(1).max(14).safeParse(one(sp.tempoh)).data,
    sourceUrl: z.url({ protocol: /^https$/ }).safeParse(one(sp.sumber)).data,
  };
  const initialInstitutionId = z.uuid().safeParse(Array.isArray(asked) ? asked[0] : asked).data;
  let institutions, reference, nec;
  try {
    const token = (await getAccessToken())!;
    [institutions, reference, nec] = await Promise.all([listInstitutions(token), getReferenceData(), listNecFields(token)]);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const from = institutions.find((i) => i.id === initialInstitutionId);
  const t = dict.admin;
  return (
    <>
      <AdminHeading
        title={t.programmeForm.newTitle}
        intro={t.programmeForm.newIntro}
        // Back to where the admin came from: the institution's profile, or the programme list.
        crumbs={
          from
            ? [
                { label: t.nav.institutions, href: `/${locale}/admin/institusi` },
                { label: from.name, href: `/${locale}/admin/institusi/${from.id}?tab=program` },
              ]
            : [{ label: t.nav.programmes, href: `/${locale}/admin/program` }]
        }
      />
      <FreshOnNavigate>
          <ProgrammeForm
            locale={locale}
            t={t}
            levels={dict.levels}
            noMatches={dict.directory.noMatches}
            institutions={institutions.map((i) => ({ value: i.id, label: i.name, keywords: i.shortName ? [i.shortName] : [] }))}
            necFields={necOptions(nec, locale)}
            initialInstitutionId={from?.id}
            prefill={prefill}
            mode="new"
            routeNames={dict.requirements.routes}
            inOther={await formWords(locale === 'ms' ? 'en' : 'ms', nec, reference)}
            cancelHref={from ? `/${locale}/admin/institusi/${from.id}?tab=program` : `/${locale}/admin/program`}
            fields={reference.fields.map((f) => ({ value: f.id, label: fieldName(f, locale) })).sort((a, b) => a.label.localeCompare(b.label, locale))}
          />
        </FreshOnNavigate>
    </>
  );
}
