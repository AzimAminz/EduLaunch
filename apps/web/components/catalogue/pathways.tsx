import Link from 'next/link';
import type { PathwayOption, PathwaysAnswer } from '@/lib/recommendation/api';
import { standingOf } from '@/lib/recommendation/standing';
import type { Dictionary, Locale } from '@/lib/i18n/locale';

interface PathwaysProps {
  locale: Locale;
  answer: Extract<PathwaysAnswer, { state: 'found' }>;
  t: Dictionary['pathways'];
  levelNames: Record<string, string>;
  institutionName: (id: string | null) => string | null;
}

/** Shown per list on the page; the service sends up to five, best first. Kept short for phones. */
const SHOWN = 3;
const STEP_KEY: Record<string, keyof Dictionary['pathways']['steps']> = { diploma: 'diploma', matrikulasi: 'matrikulasi', sijil: 'sijil', svm: 'skills', skm: 'skills', dkm: 'skills', stpm: 'stpm' };

/**
 * Other ways into a programme the student cannot enter yet: another route first (a diploma, matriculation or
 * foundation, STPM), or a similar programme. Every option was checked against a published requirement.
 */
export function Pathways({ locale, answer, t, levelNames, institutionName }: PathwaysProps) {
  const steps = answer.steps.filter((s) => STEP_KEY[s.route]);
  const option = (o: PathwayOption) => (
    <li key={o.programId}>
      <Link href={`/${locale}/teroka/${o.programId}`} className="flex items-start justify-between gap-3 rounded-[14px] border border-line px-4 py-3 hover:border-navy/40">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[15px] font-semibold">{o.name}</span>
          <span className="text-[13px] text-muted">
            {[institutionName(o.institutionId), levelNames[o.studyLevel]].filter(Boolean).join(' · ')}
          </span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold text-navy ${o.status !== 'eligible' ? 'bg-cream' : o.generalOnly ? 'bg-blue' : 'bg-mint'}`}>{t.status[standingOf(o.status, o.generalOnly) as keyof typeof t.status]}</span>
      </Link>
    </li>
  );

  return (
    <section aria-labelledby="pathways" className="flex flex-col gap-4 rounded-[22px] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="pathways" className="text-[17px] font-semibold">
          {t.title}
        </h2>
        <p className="text-sm text-muted">{t.intro}</p>
      </div>

      {steps.length === 0 && answer.similar.length === 0 && <p className="text-sm">{t.none}</p>}

      {steps.map((step) => {
        const copy = t.steps[STEP_KEY[step.route]!];
        return (
          <div key={step.route} className="flex flex-col gap-2">
            <h3 className="text-[15px] font-semibold">{copy.title}</h3>
            <p className="text-sm">{copy.body}</p>
            {step.options.length > 0 && <ul className="flex flex-col gap-2">{step.options.slice(0, SHOWN).map(option)}</ul>}
          </div>
        );
      })}
      {steps.length > 0 && <p className="text-[13px] text-muted">{t.stepNote}</p>}

      {answer.similar.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-[15px] font-semibold">{t.similar.title}</h3>
          <p className="text-sm">{t.similar.body}</p>
          <ul className="flex flex-col gap-2">{answer.similar.slice(0, SHOWN).map(option)}</ul>
        </div>
      )}
    </section>
  );
}
