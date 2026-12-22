import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AddInstitution } from '@/components/admin/add-institution';
import { AdminHeading, LoadError } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { listAdminInstitutions } from '@/lib/admin/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/** "Tambah institusi": a page of its own, starting with whether the institution is in ePanduan. */
export default async function NewInstitutionPage({ params }: PageProps<'/[lang]/admin/institusi/baharu'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <NewInstitution locale={lang} dict={dict} />
    </Suspense>
  );
}

async function NewInstitution({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireRole(locale, 'admin');
  const t = dict.admin;
  let taken: string[];
  try {
    // Institutions already added from ePanduan are left out of the list.
    taken = (await listAdminInstitutions((await getAccessToken())!)).flatMap((x) => (x.epanduanCode ? [x.epanduanCode] : []));
  } catch {
    return <LoadError text={t.errors.generic} />;
  }
  return (
    <>
      <AdminHeading crumbs={[{ label: t.nav.institutions, href: `/${locale}/admin/institusi` }]} current={t.institutions.add} title={t.institutions.add} intro={t.institutions.addPage.intro} />
      <AddInstitution locale={locale} t={t} noMatches={dict.directory.noMatches} taken={taken} />
    </>
  );
}
