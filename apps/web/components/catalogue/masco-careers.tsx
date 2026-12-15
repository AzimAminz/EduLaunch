import type { CareersAnswer } from '@/lib/catalogue/api';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';

interface MascoCareersProps {
  answer: CareersAnswer;
  locale: Locale;
  studyLevel: string;
  t: Dictionary['detail']['masco'];
}

/** Shown per card so a phone screen stays short; eMASCO has the rest. */
const GROUPS = 4;
const OCCUPATIONS = 3;
/** Which line of KESUMA's starting-salary guide belongs to the programme's level. */
const SALARY_FOR: Record<string, RegExp> = { degree: /ijazah|degree/i, diploma: /diploma/i, certificate: /sijil|skm|certificate/i, skills: /skm|sijil|skill/i };

/**
 * Careers for the programme's field of study from MASCO 2020: the occupations KESUMA's eMASCO links to its NEC field,
 * grouped by unit group, with the official starting-salary guide for the programme's level and the critical label.
 */
export function MascoCareers({ answer, locale, studyLevel, t }: MascoCareersProps) {
  if (answer.match === 'none' || !answer.release) return null;
  const name = (x: { title: string; titleEn: string | null }) => (locale === 'en' && x.titleEn ? x.titleEn : x.title);
  const level = SALARY_FOR[studyLevel];
  const date = new Date(answer.release.retrievedAt).toLocaleDateString(locale === 'en' ? 'en-MY' : 'ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <section aria-labelledby="masco-careers" className="flex flex-col gap-3 rounded-[22px] bg-white p-5 sm:p-6">
      <h2 id="masco-careers" className="text-[17px] font-semibold">
        {t.title}
      </h2>
      {answer.match === 'narrow' && <p className="text-[13px] text-muted">{t.narrow}</p>}
      {answer.match === 'reviewed' && <p className="text-[13px] text-muted">{t.reviewed}</p>}
      <ul className="flex flex-col divide-y divide-line">
        {answer.groups.slice(0, GROUPS).map((g) => {
          const salary = level ? g.salaries.find((s) => level.test(s.qualification)) : undefined;
          return (
            <li key={g.code} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <a href={`https://emasco.mohr.gov.my/masco/${g.code}`} target="_blank" rel="noreferrer" className="text-[15px] font-semibold hover:underline">
                  {name(g)}
                </a>
                {g.critical && (
                  <span title={t.criticalHint} className="rounded-full bg-cream px-2 py-0.5 text-[12px] font-semibold">
                    {t.critical}
                  </span>
                )}
              </div>
              <p className="text-[13px] text-muted">
                MASCO {g.code} · {g.occupations.slice(0, OCCUPATIONS).map(name).join(', ')}
                {g.occupations.length > OCCUPATIONS ? '…' : ''}
              </p>
              {salary && <p className="text-[13px] font-medium tabular-nums">{format(t.salary, { qualification: salary.qualification, amount: salary.amount.toLocaleString('en-MY') })}</p>}
            </li>
          );
        })}
      </ul>
      <p className="text-[12px] text-muted">{format(t.source, { source: answer.release.source, edition: answer.release.edition, date })}</p>
    </section>
  );
}
