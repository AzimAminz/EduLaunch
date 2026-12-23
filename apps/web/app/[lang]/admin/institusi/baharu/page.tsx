import { notFound, redirect } from 'next/navigation';
import { isLocale } from '@/lib/i18n/locale';

/** "Tambah institusi" is a dialog on the institution list now; this old address opens it there. */
export default async function NewInstitutionPage({ params }: PageProps<'/[lang]/admin/institusi/baharu'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  redirect(`/${lang}/admin/institusi?tambah=1`);
}
