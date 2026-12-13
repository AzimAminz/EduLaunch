import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CareerDraftRow, PrepareDrafts } from '@/components/admin/career-drafts';
import { AdminHeading, EmptyState, LoadError } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { getCareerDrafts, type CareerDraftsAnswer } from '@/lib/admin/api';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

const SHOWN_PROGRAMMES = 3;

/**
 * "Draf kerjaya": careers for NEC fields eMASCO links to no occupation. The text model proposes MASCO occupations of
 * the nearest field; an admin approves the ones that fit, and only those are shown to students.
 */
export default async function CareerDraftsPage({ params }: PageProps<'/[lang]/admin/draf-kerjaya'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <AdminHeading title={dict.admin.careerDrafts.title} intro={dict.admin.careerDrafts.intro} />
      <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
        <Drafts locale={lang} dict={dict} />
      </Suspense>
    </>
  );
}

async function Drafts({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireRole(locale, 'admin');
  const t = dict.admin.careerDrafts;
  const token = (await getAccessToken())!;
  let answer: CareerDraftsAnswer;
  try {
    answer = await getCareerDrafts(token);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  if (!answer.fields.length) return <EmptyState text={t.empty} />;
  const en = locale === 'en';
  return (
    <div className="flex flex-col gap-5">
      <PrepareDrafts locale={locale} t={t} />
      <p className="text-[13px] text-muted">{t.note}</p>
      {answer.fields.map((f) => {
        const approved = f.drafts.some((d) => d.status === 'approved');
        const shown = f.programmes.slice(0, SHOWN_PROGRAMMES);
        return (
          <section key={f.necCode} className="flex flex-col gap-3 rounded-[18px] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold">
                {f.necCode} · {f.necName ?? ''}
              </h2>
              <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${approved ? 'bg-mint text-[#145c3b]' : 'bg-cream text-[#7a4f06]'}`}>{approved ? t.solved : t.stillGap}</span>
            </div>
            <p className="text-[13px] text-muted">
              {format(t.programmes, { list: '' })}
              {shown.map((p, i) => (
                <span key={p.id}>
                  {i > 0 && ', '}
                  <Link href={`/${locale}/admin/program/${p.id}`} className="text-[#2f5bd3] hover:underline">
                    {p.name}
                  </Link>
                </span>
              ))}
              {f.programmes.length > SHOWN_PROGRAMMES && ` ${format(t.more, { n: f.programmes.length - SHOWN_PROGRAMMES })}`}
            </p>
            {f.drafts.length === 0 ? (
              <p className="text-sm text-muted">{t.noDrafts}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {f.drafts.map((d) => (
                  <CareerDraftRow
                    key={d.occupationCode}
                    locale={locale}
                    nec={f.necCode}
                    draft={{ code: d.occupationCode, title: en && d.titleEn ? d.titleEn : d.title, unit: d.unitTitle, score: d.score, status: d.status }}
                    t={t}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
