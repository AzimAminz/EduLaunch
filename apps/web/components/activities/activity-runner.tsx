'use client';

import Link from 'next/link';
import { useId, useState, useTransition } from 'react';
import { saveActivity } from '@/lib/profile/activity-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';

type T = Dictionary['activities'];
interface Step {
  prompt: string;
  options: string[];
  answer: number;
  explain: string;
}

/** Runs an activity one question at a time, then asks how much the student enjoyed it. */
export function ActivityRunner(props: {
  locale: string;
  activityId: string;
  intro: string;
  outro: string;
  steps: Step[];
  initialRating: number | null;
  initialReflection: string;
  hasInterestResult: boolean;
  links: { field: string; recommendations: string; interest: string };
  t: T;
}) {
  const { t, steps } = props;
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [right, setRight] = useState(0);
  const [finished, setFinished] = useState(false);
  const step = steps[index];
  const name = useId();

  if (!finished && step) {
    const isLast = index === steps.length - 1;
    const correct = choice === step.answer;
    return (
      <section className="flex flex-col gap-4 rounded-[22px] bg-white p-5 sm:p-7">
        {index === 0 && !checked && <p className="text-[15px]">{props.intro}</p>}
        <p className="text-[13px] font-semibold text-muted" aria-live="polite">
          {format(t.progress, { step: index + 1, total: steps.length })}
        </p>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-[17px] font-semibold leading-snug">{step.prompt}</legend>
          {step.options.map((o, i) => {
            const state = !checked ? '' : i === step.answer ? 'border-[#1f8a57] bg-mint' : i === choice ? 'border-red bg-red/10' : 'opacity-70';
            return (
              <label key={i} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-4 py-3 text-[15px] ${state} ${checked ? 'cursor-default' : 'hover:bg-bg'}`}>
                <input type="radio" name={name} value={i} checked={choice === i} disabled={checked} onChange={() => setChoice(i)} className="size-4 accent-navy" />
                {o}
              </label>
            );
          })}
        </fieldset>
        {checked && (
          <div role="status" className="flex flex-col gap-1 rounded-[12px] bg-bg p-4 text-sm">
            <p className="font-semibold">{correct ? t.correct : format(t.notQuite, { answer: step.options[step.answer] ?? '' })}</p>
            <p>{step.explain}</p>
          </div>
        )}
        <div className="flex justify-end">
          {!checked ? (
            <button
              type="button"
              disabled={choice === null}
              onClick={() => {
                setChecked(true);
                if (choice === step.answer) setRight((r) => r + 1);
              }}
              className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-50"
            >
              {t.check}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isLast) setFinished(true);
                else {
                  setIndex(index + 1);
                  setChoice(null);
                  setChecked(false);
                }
              }}
              className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90"
            >
              {isLast ? t.finish : t.next}
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="flex flex-col gap-2 rounded-[22px] bg-white p-5 sm:p-7">
        <p className="text-[17px] font-semibold">{format(t.score, { right, total: steps.length })}</p>
        <p className="text-[15px]">{props.outro}</p>
        <p className="text-[13px] text-muted">{t.scoreNote}</p>
      </section>
      <RatingForm {...props} />
    </>
  );
}

function RatingForm({ locale, activityId, initialRating, initialReflection, hasInterestResult, links, t }: Parameters<typeof ActivityRunner>[0]) {
  const [rating, setRating] = useState<number | null>(initialRating);
  const [reflection, setReflection] = useState(initialReflection);
  const [result, setResult] = useState<'saved' | keyof T['errors'] | null>(null);
  const [pending, start] = useTransition();
  const name = useId();
  const noteId = useId();
  const saved = result === 'saved';
  return (
    <>
      <form
        className="flex flex-col gap-4 rounded-[22px] bg-white p-5 sm:p-7"
        onSubmit={(e) => {
          e.preventDefault();
          if (!rating) return setResult('rating');
          start(async () => {
            const r = await saveActivity(locale, { activityId, rating, reflection });
            setResult(r.ok ? 'saved' : r.error);
          });
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[17px] font-semibold">{t.rateTitle}</legend>
          <p className="text-[13px] text-muted">{t.rateHint}</p>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={`flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-[12px] border px-1 py-2 text-center ${rating === n ? 'border-navy bg-navy text-white' : 'border-line hover:bg-bg'}`}>
                <input type="radio" name={name} value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
                <span className="text-[17px] font-bold">{n}</span>
                <span className="hidden text-[11px] leading-tight sm:block">{(t.rating as Record<string, string>)[String(n)]}</span>
              </label>
            ))}
          </div>
          {rating && <p className="text-[13px] text-muted sm:hidden">{(t.rating as Record<string, string>)[String(rating)]}</p>}
        </fieldset>
        <div className="flex flex-col gap-1">
          <label htmlFor={noteId} className="text-sm font-semibold">
            {t.reflection}
          </label>
          <textarea id={noteId} value={reflection} maxLength={500} rows={3} onChange={(e) => setReflection(e.target.value)} className="rounded-[12px] border border-line p-3 text-[15px]" aria-describedby={`${noteId}-hint`} />
          <p id={`${noteId}-hint`} className="text-[12px] text-muted">
            {t.reflectionHint}
          </p>
        </div>
        {result && (
          <p role={saved ? 'status' : 'alert'} className={`text-sm font-semibold ${saved ? 'text-[#145c3b]' : 'text-[#9c302b]'}`}>
            {saved ? t.saved : t.errors[result]}
          </p>
        )}
        <div className="flex justify-end">
          <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60">
            {pending ? t.saving : t.save}
          </button>
        </div>
      </form>
      {saved && (
        <section className="flex flex-col gap-3 rounded-[22px] bg-white p-5 sm:p-7">
          <h2 className="text-[17px] font-semibold">{t.nextTitle}</h2>
          {!hasInterestResult && <p className="text-sm text-muted">{t.noInterest}</p>}
          <div className="flex flex-wrap gap-2">
            <Link href={links.field} className="inline-flex h-11 items-center rounded-[12px] bg-navy px-5 text-sm font-semibold text-white hover:bg-navy/90">
              {t.exploreField}
            </Link>
            <Link href={hasInterestResult ? links.recommendations : links.interest} className="inline-flex h-11 items-center rounded-[12px] border border-line bg-white px-5 text-sm font-semibold hover:bg-bg">
              {hasInterestResult ? t.seeRecommendations : t.interestTest}
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
