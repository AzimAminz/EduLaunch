import Link from 'next/link';
import type { ReactNode } from 'react';
import type { CareersAnswer } from '@/lib/catalogue/api';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import type { Recommendation } from '@/lib/recommendation/api';
import { diplomaCareers, payCompared, salaryRange } from '@/lib/roadmap/after-diploma';

interface AfterDiplomaProps {
  lang: Locale;
  t: Dictionary['roadmap']['afterDiploma'];
  /** The diploma's NEC field, when the student chose it on their result. */
  field: { code: string; name: string | null } | null;
  hasResult: boolean;
  careers: CareersAnswer | null;
  degrees: Recommendation[];
}

const CAREERS = 3;
const DEGREES = 2;

const money = (r: { min: number; max: number }) => (r.min === r.max ? `RM${r.min.toLocaleString('en-MY')}` : `RM${r.min.toLocaleString('en-MY')}–RM${r.max.toLocaleString('en-MY')}`);

/**
 * "Selepas Diploma": three branches side by side (stacked on a phone), each kept short with a link to the full list.
 * Work now: MASCO careers for the diploma's field and KESUMA's diploma starting salary. Continue to a degree: degree
 * programmes from the student's recommendations. Work first: both, compared. A branch without data says so.
 */
export function AfterDiploma({ lang, t, field, hasResult, careers, degrees }: AfterDiplomaProps) {
  const groups = diplomaCareers(careers && careers.match !== 'none' ? careers.groups : []);
  const diplomaPay = salaryRange(groups, 'diploma');
  const compared = payCompared(groups);
  const name = (x: { title: string; titleEn: string | null }) => (lang === 'en' && x.titleEn ? x.titleEn : x.title);
  const results = `/${lang}/dokumen`;

  return (
    <section aria-labelledby="after-diploma-title" className="flex flex-col gap-4 rounded-[22px] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="after-diploma-title" className="text-[20px] font-bold">
          {t.title}
        </h2>
        <p className="text-sm text-muted">{field ? format(t.intro, { field: field.name ? `${field.name} (${field.code})` : field.code }) : t.introNoField}</p>
      </div>

      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-3">
        <Branch title={t.work.title} step="1">
          {!hasResult ? (
            <Missing href={results} text={t.addResult} />
          ) : !field ? (
            <Missing href={results} text={t.work.chooseField} />
          ) : groups.length === 0 ? (
            <p className="text-[13px] text-muted">{t.work.preparing}</p>
          ) : (
            <>
              <p className="text-[13px] font-medium tabular-nums">{diplomaPay ? format(t.work.salary, { range: money(diplomaPay) }) : t.work.noSalary}</p>
              <ul className="flex flex-col gap-1 text-[14px]">
                {groups.slice(0, CAREERS).map((g) => (
                  <li key={g.code}>
                    <a href={`https://emasco.mohr.gov.my/masco/${g.code}`} target="_blank" rel="noreferrer" className="font-semibold hover:underline">
                      {name(g)}
                    </a>
                    {g.critical && <span className="ml-2 whitespace-nowrap rounded-full bg-cream px-2 py-0.5 text-[11px] font-semibold">{t.work.critical}</span>}
                  </li>
                ))}
              </ul>
              {groups.length > CAREERS && <p className="text-[12px] text-muted">{format(t.work.more, { count: groups.length - CAREERS })}</p>}
            </>
          )}
        </Branch>

        <Branch title={t.degree.title} step="2">
          {!hasResult ? (
            <Missing href={results} text={t.addResult} />
          ) : degrees.length === 0 ? (
            <Missing href={results} text={t.degree.none} />
          ) : (
            <>
              <p className="text-[13px] font-medium">{format(t.degree.count, { count: degrees.length })}</p>
              <ul className="flex flex-col gap-1 text-[14px]">
                {degrees.slice(0, DEGREES).map((d) => (
                  <li key={d.programId} className="flex flex-col">
                    <Link href={`/${lang}/teroka/${d.programId}`} className="font-semibold hover:text-[#2f5bd3]">
                      {d.programName}
                    </Link>
                    <span className="text-[12px] text-muted">{d.eligibility === 'eligible' ? t.degree.eligible : t.degree.almost}</span>
                  </li>
                ))}
              </ul>
              <Link href={`/${lang}/cadangan`} className="text-[13px] font-semibold underline underline-offset-2">
                {t.degree.all}
              </Link>
            </>
          )}
        </Branch>

        <Branch title={t.both.title} step="3">
          <p className="text-[13px]">{t.both.body}</p>
          {compared && <p className="text-[12px] text-muted">{t.both.compare}</p>}
          {compared && (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px] tabular-nums">
              <dt className="text-muted">{t.both.now}</dt>
              <dd className="font-medium">{money(compared.diploma)}</dd>
              <dt className="text-muted">{t.both.later}</dt>
              <dd className="font-medium">{money(compared.degree)}</dd>
            </dl>
          )}
        </Branch>
      </ul>

      <p className="text-[12px] text-muted">{careers?.release ? format(t.source, { edition: careers.release.edition }) : t.sourceNoSalary}</p>
    </section>
  );
}

function Branch({ title, step, children }: { title: string; step: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 rounded-[16px] bg-bg p-4">
      <h3 className="flex items-center gap-2 text-[15px] font-bold">
        <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-navy text-[12px] text-white">
          {step}
        </span>
        {title}
      </h3>
      {children}
    </li>
  );
}

function Missing({ href, text }: { href: string; text: string }) {
  return (
    <Link href={href} className="text-[13px] font-semibold text-[#2f5bd3] underline underline-offset-2">
      {text}
    </Link>
  );
}
