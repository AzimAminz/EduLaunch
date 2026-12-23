import Link from 'next/link';
import type { ReactNode } from 'react';
import { EducationLevelEditor } from '@/components/profile/education-level-editor';
import { getReferenceData, localName } from '@/lib/catalogue/api';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { loadMeritInputs, studentMerit } from '@/lib/merit/student';
import { getMe, listRecords, type AcademicRecord } from '@/lib/profile/api';
import { higherChoicesFor, recordFormFor, recordLabel } from '@/lib/profile/records';

const button = 'inline-flex h-11 items-center justify-center rounded-[12px] px-5 text-sm font-semibold transition-colors';

function Panel({ id, title, description, children }: { id?: string; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-title` : undefined} className="flex flex-col gap-4 rounded-[18px] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h3 id={id ? `${id}-title` : undefined} className="text-[17px] font-semibold">
          {title}
        </h3>
        {description && <p className="text-sm text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Academic profile panels (education level, current results, merit summary, and saved records),
 * reused inside Settings (/tetapan?bahagian=akademik).
 */
export async function AcademicProfilePanels({ lang, dict, token }: { lang: Locale; dict: Dictionary; token: string }) {
  const t = dict.profile;
  let me: Awaited<ReturnType<typeof getMe>>;
  let history: AcademicRecord[];
  let reference: Awaited<ReturnType<typeof getReferenceData>>;
  try {
    [me, history, reference] = await Promise.all([getMe(token), listRecords(token), getReferenceData()]);
  } catch {
    return (
      <p role="alert" className="rounded-[18px] border border-line bg-white p-6 text-sm">
        {dict.academic.loadError}
      </p>
    );
  }

  const higher = me.educationLevel ? higherChoicesFor(me.educationLevel) : [];
  const form = me.educationLevel ? recordFormFor(me.educationLevel) : null;
  const record =
    history.find((r) => (higher as string[]).includes(r.qualification)) ?? (form ? history.find((r) => r.qualification === form.qualification && r.kind === form.kind) : undefined);
  const others = history.filter((r) => r.id !== record?.id).slice(0, 5);
  const label = (r: AcademicRecord) => recordLabel(r, dict.academic.history);
  const subjectName = new Map(reference.subjects.map((s) => [s.id, localName(s, lang)]));

  const missing = !me.educationLevel
    ? { text: t.next.levelBody, title: t.next.level, href: '#tahap', action: t.next.levelAction }
    : !record
      ? { text: t.next.resultsBody, title: t.next.results, href: `/${lang}/dokumen?dari=tetapan:akademik`, action: t.next.resultsAction }
      : null;

  return (
    <>
      {missing && (
        <div role="status" className="flex flex-col gap-3 rounded-[18px] bg-cream p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.5">
            <p className="font-semibold">{missing.title}</p>
            <p className="text-sm text-muted">{missing.text}</p>
          </div>
          <Link href={missing.href} className={`${button} shrink-0 self-start bg-navy text-white hover:bg-navy/90 sm:self-center`}>
            {missing.action} →
          </Link>
        </div>
      )}

      <EducationLevelEditor
        locale={lang}
        title={t.levelTitle}
        description={t.levelHint}
        initial={{ level: me.educationLevel, formYear: me.formYear, higherQualification: me.higherQualification }}
        onboarding={dict.onboarding}
        errors={dict.auth.errors}
        qualifications={dict.higher.qualifications}
        history={dict.academic.history}
        savedLabel={t.levelSaved}
        labels={t.levelEditor}
      />

      <Panel id="keputusan" title={t.academicTitle} description={t.academicHint}>
        {record ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{label(record)}</p>
              <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${record.status === 'confirmed' ? 'bg-mint text-[#1f6b47]' : 'bg-cream text-[#8a6100]'}`}>
                {dict.academic.status[record.status]}
              </span>
            </div>
            {(record.cgpa !== null || record.muetBand !== null) && (
              <dl className="grid grid-cols-2 gap-3">
                {record.cgpa !== null && (
                  <div className="rounded-[14px] bg-bg px-4 py-3">
                    <dt className="text-[13px] text-muted">{t.cgpa}</dt>
                    <dd className="text-[24px] font-bold tabular-nums">{record.cgpa.toFixed(2)}</dd>
                  </div>
                )}
                {record.muetBand !== null && (
                  <div className="rounded-[14px] bg-bg px-4 py-3">
                    <dt className="text-[13px] text-muted">MUET</dt>
                    <dd className="text-[24px] font-bold tabular-nums">{record.muetBand === 5.5 ? '5+' : record.muetBand.toFixed(1)}</dd>
                  </div>
                )}
              </dl>
            )}
            {record.subjects.length > 0 && (
              <table className="w-full text-[15px]">
                <thead className="sr-only">
                  <tr>
                    <th>{t.subject}</th>
                    <th>{t.grade}</th>
                  </tr>
                </thead>
                <tbody>
                  {record.subjects.map((s) => (
                    <tr key={s.subjectId + (s.customName ?? '')} className="border-b border-line last:border-0">
                      <td className="py-2.5 pr-3">{s.customName ?? subjectName.get(s.subjectId) ?? '—'}</td>
                      <td className="w-16 py-2.5 text-right font-bold tabular-nums">{s.grade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="flex flex-wrap gap-2">
              <Link href={`/${lang}/dokumen?dari=tetapan:akademik`} className={`${button} bg-navy text-white hover:bg-navy/90`}>
                {t.updateResults}
              </Link>
              <Link href={`/${lang}/dokumen/rekod/${record.id}?dari=tetapan:akademik`} className={`${button} border border-line bg-white hover:bg-bg`}>
                {t.viewRecord}
              </Link>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">{t.noResultsBody}</p>
        )}
      </Panel>

      {me.educationLevel !== 'form1_3' && (
        <Panel title={t.meritTitle} description={t.meritHint}>
          <MeritSummary lang={lang} dict={dict} token={token} />
        </Panel>
      )}

      {others.length > 0 && (
        <Panel title={dict.academic.history.title} description={dict.academic.history.intro}>
          <ul className="flex flex-col">
            {others.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 first:pt-0 last:border-0 last:pb-0">
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">{label(r)}</span>
                  <span className="text-[13px] text-muted">
                    {dict.academic.status[r.status]}
                    {r.subjects.length > 0 && ` · ${format(dict.academic.history.subjects, { count: r.subjects.length })}`}
                    {r.cgpa !== null && ` · ${t.cgpa} ${r.cgpa.toFixed(2)}`}
                  </span>
                </span>
                <Link href={`/${lang}/dokumen/rekod/${r.id}?dari=tetapan:akademik`} className="text-sm font-semibold underline underline-offset-2">
                  {dict.academic.history.open}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

async function MeritSummary({ lang, dict, token }: { lang: Locale; dict: Dictionary; token: string }) {
  const t = dict.profile.merit;
  const inputs = await loadMeritInputs(token, lang).catch(() => null);
  const merit = inputs ? studentMerit(inputs) : null;
  if (!inputs || merit === null) return <p className="text-sm text-muted">{t.empty}</p>;
  const target = inputs.basis === 'target';
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <span aria-hidden className="h-12 w-1.5 rounded-full bg-yellow" />
        <div className="flex flex-col">
          <p className="text-[13px] text-muted">{target ? t.labelTarget : t.label}</p>
          <p className="text-[32px] font-bold leading-none tabular-nums">{merit.toFixed(2)}</p>
        </div>
      </div>
      <Link href={`/${lang}/merit-lab?dari=tetapan:akademik`} className={`${button} border border-line bg-white hover:bg-bg`}>
        {t.tryIt}
      </Link>
      {target && <p className="w-full text-[13px] text-muted">{t.fromTarget}</p>}
    </div>
  );
}
