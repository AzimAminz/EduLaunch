import Link from 'next/link';
import { format, type Dictionary } from '@/lib/i18n/locale';
import type { Targets } from '@/lib/roadmap/types';
import { tipFor } from '@/lib/roadmap/view';
import { Status } from './status';

const SHOWN = 3;

/** One thing to do instead, for students whose SPM is over. */
export interface OtherWay {
  text: string;
  href: string | null;
}

/** Grade targets for the chosen field: now, the minimum and the target of each subject, the most useful one first. */
export function TargetPlanner({ t, plan, names, generalOnly, blocking, resultsHref, otherWays }: {
  t: Dictionary['roadmap']['targets'];
  plan: Targets;
  names: ReadonlyMap<string, string>;
  generalOnly: boolean;
  /** Conditions of the closest programme the student misses that no grade above covers (a subject never taken…). */
  blocking: string[];
  resultsHref: string;
  otherWays: OtherWay[];
}) {
  const open = plan.mode !== 'fixed';
  const { opens } = plan;
  const met = plan.goal === 'diploma' ? t.opens.diploma : plan.mode === 'degree' ? (generalOnly ? t.opens.general : t.opens.degree) : t.opens.degreeSpm;
  const numbers = plan.numbers.map((n) => {
    const show = (v: number) => (n.kind === 'cgpa' ? v.toFixed(2) : format(t.band, { n: v }));
    const done = n.current !== null && n.current >= n.suggested;
return { id: n.kind, name: t[n.kind], done, current: n.current === null ? null : show(n.current), required: show(n.required), suggested: show(n.suggested) };
  });
  // What is already good enough takes one line; the cards are for what still needs work.
  const reached = [...numbers.filter((n) => n.done).map((n) => ({ id: n.id as string, name: n.name, value: n.current })), ...plan.subjects.filter((s) => s.priority === 'done').map((s) => ({ id: s.subjectId, name: names.get(s.subjectId) ?? '', value: s.current }))];
  const ahead = numbers.filter((n) => !n.done);
  const rows = plan.subjects.filter((s) => s.priority !== 'done').map((s, i) => {
    const name = names.get(s.subjectId) ?? '';
    return (
      <li key={s.subjectId} className="flex flex-col gap-2.5 rounded-[16px] border border-line bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[15px] font-semibold leading-snug">{name}</h3>
          {i === 0 && open && s.current !== null && <Status tone="warn">{t.start}</Status>}
        </div>
        <Grades t={t} current={s.current ?? t.none} required={s.required} suggested={open && s.current !== null ? s.suggested : null} />
        {open && s.current === null && <p className="text-sm">{t.notTakenHelp}</p>}
        {open && s.current !== null && (
          <details className="group text-sm">
            <summary className="flex min-h-9 cursor-pointer items-center font-medium text-info-ink underline underline-offset-4">{t.how}</summary>
            <p className="pt-1">{t.tips[tipFor(name)]}</p>
          </details>
        )}
      </li>
    );
  });
  return (
    <section aria-labelledby="sasaran" className="flex flex-col gap-4 rounded-[22px] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="sasaran" className="text-xl font-semibold">{t.title[plan.mode]}</h2>
          <Link href={resultsHref} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">{t.edit}</Link>
        </div>
        {plan.mode !== 'school' && opens.total > 0 && (
          <p className="text-[15px]">
            {opens.now ? format(met, { open: opens.now, total: opens.total }) : t.opens.zero}
            {open && opens.suggested > opens.now && ` ${format(t.opens.suggested, { open: opens.suggested, total: opens.total })}`}
          </p>
        )}
      </div>
      {blocking.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-[16px] bg-warn-soft p-4 text-sm text-warn-ink">
          <h3 className="font-semibold">{t.blocking}</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5">{blocking.map((b) => <li key={b}>{b}</li>)}</ul>
        </div>
      )}
      {ahead.length + rows.length > 0 && <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ahead.map((n) => (
          <li key={n.id} className="flex flex-col gap-2.5 rounded-[16px] border border-line bg-white p-4">
            <h3 className="text-[15px] font-semibold">{n.name}</h3>
            <Grades t={t} current={n.current ?? t.none} required={n.required} suggested={n.suggested} />
          </li>
        ))}
        {rows.slice(0, SHOWN)}
      </ul>}
      {rows.length > SHOWN && (
        <details className="text-sm">
          <summary className="flex min-h-11 w-fit cursor-pointer items-center font-semibold underline underline-offset-4">{format(t.more, { n: rows.length })}</summary>
          <ul className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">{rows.slice(SHOWN)}</ul>
        </details>
      )}
      {reached.length > 0 && (
        <ul aria-label={t.reached} className="flex flex-wrap gap-2 text-sm">
          {reached.map((r) => (
            <li key={r.id} className="rounded-full bg-ok-soft px-3 py-1.5 text-ok-ink"><span aria-hidden>✓ </span>{r.name} <span className="font-semibold">{r.value}</span></li>
          ))}
        </ul>
      )}
      {otherWays.length > 0 && (
        <div className="flex flex-col gap-1.5 text-sm">
          <h3 className="font-semibold">{t.fixedTitle}</h3>
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            {otherWays.map((w) => <li key={w.text}>{w.href ? <Link href={w.href} scroll={false} className="underline underline-offset-4">{w.text}</Link> : w.text}</li>)}
          </ul>
        </div>
      )}
      {plan.mode !== 'school' && <p className="text-xs text-muted">{t.disclaimer}</p>}
    </section>
  );
}

function Grades({ t, current, required, suggested }: { t: Dictionary['roadmap']['targets']; current: string; required: string; suggested: string | null }) {
  const cell = 'flex flex-1 flex-col items-center rounded-[10px] py-1.5';
  return (
    <dl className="flex gap-1.5 text-center">
      <div className={`${cell} bg-bg`}><dt className="text-xs text-muted">{t.current}</dt><dd className="font-semibold">{current}</dd></div>
      <div className={`${cell} bg-bg`}><dt className="text-xs text-muted">{t.required}</dt><dd className="font-semibold">{required}</dd></div>
      {suggested && <div className={`${cell} bg-yellow`}><dt className="text-xs">{t.suggested}</dt><dd className="font-semibold">{suggested}</dd></div>}
    </dl>
  );
}
