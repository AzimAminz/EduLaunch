import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { CareerFields, CheckNow } from '@/components/admin/career-drafts';
import { AdminHeading, EmptyState, Explain, LoadError, timeAgo } from '@/components/admin/ui';
import { PageSkeleton } from '@/components/ui/skeleton';
import { getCareerDrafts, type CareerDraftsAnswer } from '@/lib/admin/api';
import { getReferenceData, localNec } from '@/lib/catalogue/api';
import { awaitsChoice, searchIsLate } from '@/lib/admin/careers';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { format, isLocale, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { getAccessToken, requireRole } from '@/lib/supabase/server';

/**
 * "Kerjaya": careers for NEC fields eMASCO links to no occupation. The service looks for MASCO occupations of the
 * same field group once a week; the admin picks the ones that fit. Until then students see the group's general careers.
 * A list of fields on the left, the chosen one on the right (a panel over the list on a phone).
 */
export default async function CareerDraftsPage({ params }: PageProps<'/[lang]/admin/draf-kerjaya'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <Suspense fallback={<PageSkeleton label={dict.meta.loading} />}>
      <Drafts locale={lang} dict={dict} />
    </Suspense>
  );
}

/** NEC's catch-all names end in "not further defined", which says nothing to the reader. */
const plain = (name: string) => name.replace(/ Tidak Dijelaskan dengan Lebih Lanjut$/i, '').replace(/ not further defined$/i, '');

async function Drafts({ locale, dict }: { locale: Locale; dict: Dictionary }) {
  await requireRole(locale, 'admin');
  const t = dict.admin.careerDrafts;
  let answer: CareerDraftsAnswer;
  let nec;
  try {
    [answer, { necFields: nec }] = await Promise.all([getCareerDrafts((await getAccessToken())!), getReferenceData()]);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  const names = new Map(localNec(nec, locale).map((n) => [n.code, plain(n.name)]));
  // A field eMASCO now covers, or that no programme uses any more, needs nothing from here.
  const fields = answer.fields
    .filter((f) => f.isGap)
    .map((f) => {
      // The field group: the same first three digits, written as its "not further defined" code (0230 for 0231).
      const group = `${f.necCode.slice(0, 3)}0`;
      return {
        nec: f.necCode,
        name: names.get(f.necCode) ?? plain((locale === 'ms' && f.necNameMs) || f.necName || f.necCode),
        group: names.has(group) ? { code: group, name: names.get(group)! } : undefined,
        programmes: f.programmes.map((p) => p.name),
        options: [...f.drafts]
          .sort((a, b) => Number(b.status === 'approved') - Number(a.status === 'approved') || b.score - a.score)
          .map((d) => ({ code: d.occupationCode, title: locale === 'en' && d.titleEn ? d.titleEn : d.title, unit: d.unitTitle, chosen: d.status === 'approved' })),
        waiting: awaitsChoice(f),
      };
    });
  const now = new Date().getTime();
  const late = searchIsLate(answer.checkedAt, now);
  return (
    <>
      <AdminHeading
        title={dict.admin.nav.careerDrafts}
        intro={
          <span className={late ? 'text-warn-ink' : undefined}>
            {late ? t.late : answer.checkedAt ? format(t.checkedLine, { when: timeAgo(answer.checkedAt, now, dict.admin) }) : t.neverChecked}
          </span>
        }
        actions={<CheckNow locale={locale} t={t} />}
      />
      <div className="flex flex-col gap-4">
        {fields.length === 0 ? <EmptyState done text={t.empty} /> : <CareerFields locale={locale} fields={fields} t={t} paging={dict.admin.pagination} />}
        <Explain label={t.how}>{t.intro}</Explain>
      </div>
    </>
  );
}
