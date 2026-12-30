import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AdminIcon } from '@/components/admin/icons';
import { NewResultRelease, RemoveResultRelease } from '@/components/admin/result-release-form';
import { AdminHeading, Chip, EmptyState, LoadError, listStyle } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { listResultReleases, type ResultRelease } from '@/lib/engagement/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/**
 * "Notis keputusan": an admin records when SPM, STPM or matriculation results come out, from the official
 * announcement. On that date, students who still have to enter those results get a notice in the Android app (the website has no notices page).
 */
export default async function ResultReleasesPage({ params }: PageProps<'/[lang]/admin/pengumuman-keputusan'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <Releases locale={lang} dict={dict} />
    </Suspense>
  );
}

const ZONE = 'Asia/Kuala_Lumpur';

async function Releases({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireRole(locale, 'admin');
  const t = dict.admin.resultReleases;
  const cancel = dict.admin.programme.actions.cancel;
  const token = (await getAccessToken())!;
  let releases: ResultRelease[];
  try {
    releases = await listResultReleases(token);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const part = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00+08:00`).toLocaleDateString(locale === 'ms' ? 'ms-MY' : 'en-MY', { ...options, timeZone: ZONE });
  const thisYear = Number(new Date().toLocaleDateString('en-CA', { timeZone: ZONE }).slice(0, 4));
  const create = <NewResultRelease t={t} cancel={cancel} defaultYear={thisYear - 1} />;

  return (
    <>
      <AdminHeading title={t.title} intro={t.intro} actions={releases.length > 0 && create} />
      {releases.length === 0 ? (
        <EmptyState icon="bell" text={t.empty} action={create} />
      ) : (
        <ul className={listStyle.shell}>
          {releases.map((r) => {
            const name = format(t.itemTitle, { exam: t.exams[r.exam], year: r.examYear });
            return (
              <li key={r.id} className="flex items-center gap-4 border-t border-[#edf0f5] px-4 py-3.5 first:border-t-0">
                <time dateTime={r.releaseDate} className={`flex size-14 shrink-0 flex-col items-center justify-center rounded-[12px] ${r.sentAt ? 'bg-idle-soft text-idle-ink' : 'bg-info-soft text-info-ink'}`}>
                  <span className="text-[19px] font-bold leading-none">{part(r.releaseDate, { day: 'numeric' })}</span>
                  <span className="text-[12px] font-semibold">{part(r.releaseDate, { month: 'short', year: '2-digit' })}</span>
                </time>
                <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <p className="font-semibold">{name}</p>
                  <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1">
                    <Chip tone={r.sentAt ? 'ok' : 'info'} icon={r.sentAt ? 'check' : 'clock'}>
                      {r.sentAt ? format(t.sent, { count: r.recipients ?? 0 }) : t.waiting}
                    </Chip>
                    <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" title={r.sourceUrl} className="inline-flex min-w-0 items-center gap-1 text-[13px] font-medium text-info hover:underline">
                      <AdminIcon name="external" size={13} className="shrink-0" />
                      <span className="truncate">{r.sourceUrl.replace(/^https?:\/\//, '').split('/')[0]}</span>
                    </a>
                  </div>
                </div>
                {!r.sentAt && <RemoveResultRelease id={r.id} name={name} cancel={cancel} t={t} />}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
