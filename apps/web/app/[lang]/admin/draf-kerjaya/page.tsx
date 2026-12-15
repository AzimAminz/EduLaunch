import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CareerDraftRow, PrepareDrafts } from '@/components/admin/career-drafts';
import { AdminIcon } from '@/components/admin/icons';
import { QualityTabs } from '@/components/admin/quality-tabs';
import { AdminHeading, Chip, EmptyState, IconTile, LoadError, focusRing } from '@/components/admin/ui';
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
  const token = (await getAccessToken())!;
  let answer: CareerDraftsAnswer;
  try {
    answer = await getCareerDrafts(token);
  } catch {
    return <LoadError text={dict.admin.errors.generic} />;
  }
  if (!answer.fields.length) return <EmptyState done text={t.empty} />;
  const en = locale === 'en';
  const waiting = (f: CareerDraftsAnswer['fields'][number]) => f.drafts.filter((d) => d.status === 'pending').length;
  const ORDER = { pending: 0, approved: 1, rejected: 2 } as const;
  // Fields still waiting come first and open; the finished ones stay folded.
  const fields = [...answer.fields].sort((a, b) => Number(waiting(b) > 0) - Number(waiting(a) > 0));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[62ch] text-sm text-muted">{t.intro}</p>
        <PrepareDrafts locale={locale} t={t} />
      </div>
      {fields.map((f) => {
        const approved = f.drafts.filter((d) => d.status === 'approved').length;
        const left = waiting(f);
        const shown = f.programmes.slice(0, SHOWN_PROGRAMMES);
        return (
          <details key={f.necCode} open={left > 0 || f.drafts.length === 0} className="group rounded-[14px] border border-line bg-white">
            <summary className={`flex cursor-pointer list-none items-center gap-3 rounded-[14px] px-4 py-3.5 hover:bg-[#f7f9fd] [&::-webkit-details-marker]:hidden ${focusRing}`}>
              <IconTile icon="briefcase" tone={left ? 'warn' : approved ? 'ok' : 'idle'} />
              <div className="flex min-w-0 flex-1 flex-col gap-x-4 gap-y-1 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 flex-col">
                <h2 className="text-balance sm:truncate text-[15px] font-semibold">{f.necName ?? f.necCode}</h2>
                <p className="text-[13px] text-muted">NEC {f.necCode}</p>
                </div>
              <span className="flex flex-wrap gap-1.5">
                {left > 0 && (
                  <Chip tone="warn" icon="clock">
                    {format(t.waiting, { n: left })}
                  </Chip>
                )}
                {approved > 0 && (
                  <Chip tone="ok" icon="check">
                    {format(t.approvedCount, { n: approved })}
                  </Chip>
                )}
                {f.drafts.length > 0 && left + approved === 0 && <Chip tone="bad">{t.stillGap}</Chip>}
              </span>
              </div>
              <AdminIcon name="chevronDown" size={16} className="text-muted transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="border-t border-line px-4 pb-2 pt-3">
              <ul className="flex flex-wrap gap-1.5 pb-2">
                {shown.map((p) => (
                  <li key={p.id} className="min-w-0 max-w-full">
                    <Link href={`/${locale}/admin/program/${p.id}`} className={`inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full bg-idle-soft px-3 text-[13px] font-medium text-idle-ink hover:underline ${focusRing}`}>
                      <AdminIcon name="programme" size={13} className="shrink-0" />
                      <span className="truncate">{p.name}</span>
                    </Link>
                  </li>
                ))}
                {f.programmes.length > SHOWN_PROGRAMMES && <li className="self-center text-[13px] text-muted">{format(t.more, { n: f.programmes.length - SHOWN_PROGRAMMES })}</li>}
              </ul>
              {f.drafts.length === 0 ? (
                <p className="pb-3 text-sm text-muted">{t.noDrafts}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-[#edf0f5]">
                  {[...f.drafts]
                    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.score - a.score)
                    .map((d) => (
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
            </div>
          </details>
        );
      })}
    </div>
  );
}
