import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { RemoveResultRelease, ResultReleaseForm } from '@/components/admin/result-release-form';
import { AdminHeading, EmptyState, LoadError } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { listResultReleases, type ResultRelease } from '@/lib/engagement/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/**
 * "Pengumuman keputusan": an admin records when SPM, STPM or matriculation results come out, from the official
 * announcement. On that date, students who still have to enter those results get a notice in Kemas kini.
 */
export default async function ResultReleasesPage({ params }: PageProps<'/[lang]/admin/pengumuman-keputusan'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <AdminHeading title={dict.admin.resultReleases.title} intro={dict.admin.resultReleases.intro} />
      <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
        <Releases locale={lang} dict={dict} />
      </Suspense>
    </>
  );
}

async function Releases({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireRole(locale, 'admin');
  const t = dict.admin.resultReleases;
  const token = (await getAccessToken())!;
  let releases: ResultRelease[];
  try {
    releases = await listResultReleases(token);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const date = (iso: string) => new Date(`${iso}T00:00:00+08:00`).toLocaleDateString(locale === 'ms' ? 'ms-MY' : 'en-MY', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' });
  const thisYear = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).slice(0, 4));

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">{t.newTitle}</h2>
        <ResultReleaseForm t={t} defaultYear={thisYear - 1} />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-[18px] font-bold">{t.listTitle}</h2>
        {releases.length === 0 ? (
          <EmptyState text={t.empty} />
        ) : (
          <ul className="flex flex-col gap-3">
            {releases.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 rounded-[18px] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="font-semibold">{format(t.itemTitle, { exam: t.exams[r.exam], year: r.examYear })}</p>
                  <p className="text-sm text-muted">{format(t.itemDate, { date: date(r.releaseDate) })}</p>
                  <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="truncate text-[13px] text-[#2f5bd3] underline underline-offset-2">
                    {r.sourceUrl}
                  </a>
                  <p className={`text-[13px] font-medium ${r.sentAt ? 'text-[#1f6b47]' : 'text-muted'}`}>
                    {r.sentAt ? format(t.sent, { count: r.recipients ?? 0 }) : t.waiting}
                  </p>
                </div>
                {!r.sentAt && <RemoveResultRelease id={r.id} t={t} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
