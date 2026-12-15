import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { CareerFields, CheckNow } from '@/components/admin/career-drafts';
import { QualityTabs } from '@/components/admin/quality-tabs';
import { AdminHeading, EmptyState, Explain, IconTile, LoadError, timeAgo } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { getCareerDrafts, type CareerDraftsAnswer } from '@/lib/admin/api';
import { awaitsChoice, searchIsLate } from '@/lib/admin/careers';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/**
 * "Kerjaya": careers for NEC fields eMASCO links to no occupation. The service looks for MASCO occupations of the
 * nearest field once a week; the admin ticks the ones that fit. Until then students see the nearest field's careers.
 */
export default async function CareerDraftsPage({ params }: PageProps<'/[lang]/admin/draf-kerjaya'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <>
      <AdminHeading title={dict.admin.nav.quality} />
      <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
        <QualityTabs locale={lang} dict={dict} current="careers" />
        <Drafts locale={lang} dict={dict} />
      </Suspense>
    </>
  );
}

async function Drafts({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireRole(locale, 'admin');
  const t = dict.admin.careerDrafts;
  let answer: CareerDraftsAnswer;
  try {
    answer = await getCareerDrafts((await getAccessToken())!);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  // A field eMASCO now covers, or that no programme uses any more, needs nothing from here.
  const fields = answer.fields
    .filter((f) => f.isGap)
    .map((f) => ({
      nec: f.necCode,
      // NEC's catch-all codes end in "not further defined", which says nothing to the reader.
      name: f.necName?.replace(/ not further defined$/i, '') ?? f.necCode,
      programmes: f.programmes.map((p) => p.name),
      options: [...f.drafts]
        .sort((a, b) => Number(b.status === 'approved') - Number(a.status === 'approved') || b.score - a.score)
        .map((d) => ({ code: d.occupationCode, title: locale === 'en' && d.titleEn ? d.titleEn : d.title, unit: d.unitTitle, chosen: d.status === 'approved' })),
      waiting: awaitsChoice(f),
    }));
  const waiting = fields.filter((f) => f.waiting).length;
  const now = new Date().getTime();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-white p-4 sm:px-5">
        <IconTile icon={waiting ? 'briefcase' : 'check'} tone={waiting ? 'warn' : 'ok'} />
        <div className="min-w-0 flex-1 basis-[220px]">
          <h2 className="text-[15px] font-semibold">{waiting ? format(t.waiting, { n: waiting }) : t.clear}</h2>
          <p className="text-[13px] text-muted">
            {searchIsLate(answer.checkedAt, now) ? t.late : t.weekly}
            {answer.checkedAt && ` ${format(t.lastChecked, { when: timeAgo(answer.checkedAt, now, dict.admin) })}`}
          </p>
        </div>
        <CheckNow locale={locale} t={t} />
      </div>
      {fields.length === 0 ? <EmptyState done text={t.empty} /> : <CareerFields locale={locale} fields={fields} t={t} paging={dict.admin.pagination} />}
      <Explain label={t.how}>{t.intro}</Explain>
    </div>
  );
}
