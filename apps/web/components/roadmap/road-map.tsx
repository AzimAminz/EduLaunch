'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { Modal } from '@/components/ui/modal';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { chooseField, chooseGoal } from '@/lib/roadmap/actions';
import { NOTHING, asks, beforeOf, nextQuestion, pickOf, repick, tiersOf, type Answers, type Before, type Picks } from '@/lib/roadmap/questions';
import type { Qualification } from '@/lib/roadmap/types';
import type { Career, CareerTier, RouteView, StepView } from '@/lib/roadmap/view';
import { FieldPicker, useFieldChoice, type FieldOption } from './field-picker';
import { ProgrammeList, type Choices } from './programme-list';
import { Chevron, Status } from './status';
import { CareerPanel, LISTED, StepPanel, type PanelWords } from './stop-panels';

export type MapWords = PanelWords & Pick<Dictionary['roadmap'], 'map' | 'ask' | 'close' | 'picks'>;
/** What the student answered before, kept in their plan. */
export interface SavedPath {
  route: Qualification;
  end: Qualification;
  picks: Picks;
}
type Open = { kind: 'step'; step: StepView } | { kind: 'career' };

/**
 * The way to one field. It asks one thing at a time (what to take after the student's stage, which programme, then work
 * or further study, where the next programmes follow on from the one just chosen, then which work) and draws only the
 * path they chose, from where they are now to the careers. Each stop opens what there is to choose there: the
 * programmes or courses of the field at that level, careers to aim for.
 */
export function RoadMap({ t, field, fieldName, now, afterSpm, why, routes, careers, mine, saved, holds = null, home, target = null, canSave = true, explore, choices, spmOnly = false, fields, suggested, degreeNotes, diplomaNotes }: {
  t: MapWords;
  field: string;
  fieldName: string;
  now: string;
  /** The first question can name SPM; Form 1 to 3 and later stages are asked more generally. */
  afterSpm: boolean;
  /** Why the field is suggested; read in the details of the degree. */
  why: string[];
  routes: RouteView[];
  careers: Record<CareerTier, Career[]>;
  /** The student chose this field; otherwise they are only looking at it. */
  mine: boolean;
  /** The roadmap's address, which opens on the student's own field. */
  home: string;
  saved: SavedPath | null;
  /** The qualification after SPM the student already has: the first programmes follow on from that. */
  holds?: Before | null;
  /** The career saved with this field, by its Malay title. */
  target?: string | null;
  /** False while looking at another qualification's path, which is not the student's own. */
  canSave?: boolean;
  /** Where each kind of programme is listed in Teroka. */
  explore: Partial<Record<Qualification, string>>;
  choices: Choices;
  /** Degrees are judged on the SPM results alone: the student has no pre-university results yet. */
  spmOnly?: boolean;
  fields: FieldOption[];
  /** Keys of the suggested fields, listed first. */
  suggested: string[];
  /** The grades to aim for, under a map that ends in a degree, and under one that ends before it. */
  degreeNotes?: ReactNode;
  diplomaNotes?: ReactNode;
}) {
  const [answers, setAnswers] = useState<Answers>(saved ? { route: saved.route, end: saved.end, picks: saved.picks, passed: 0, asked: true } : NOTHING);
  /** The answers before each one, to go back through. */
  const [past, setPast] = useState<Answers[]>([]);
  const [career, setCareer] = useState(target);
  const [open, setOpen] = useState<Open | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, start] = useTransition();
  const choice = useFieldChoice(home, canSave);
  const m = t.map;
  const has = (tier: CareerTier) => careers[tier].length > 0;
  const listed = (q: Qualification) => Boolean(choices[q]?.length);
  const nameOf = (q: Qualification) => {
    const id = pickOf(answers.picks, q);
    return id ? (choices[q]?.find((c) => c.id === id)?.name ?? id) : null;
  };
  const question = routes.length ? nextQuestion(routes, answers, has, listed) : null;

  // A new question takes the focus, so a keyboard or screen reader user hears it; not on the first draw.
  const title = useRef<HTMLHeadingElement>(null);
  const at = question?.kind === 'after' || question?.kind === 'programme' ? `${question.kind} ${question.step.qualification}` : question?.kind;
  const asked = useRef(at);
  useEffect(() => {
    if (asked.current !== at) title.current?.focus({ preventScroll: true });
    asked.current = at;
  }, [at]);

  const save = (action: () => Promise<{ ok: boolean }>, done?: () => void) =>
    start(async () => {
      setFailed(false);
      if ((await action()).ok) done?.();
      else setFailed(true);
    });
  const goal = (q: Extract<typeof question, { kind: 'map' }>, aim: string | null, picks: Picks = answers.picks) => ({
    field,
    route: q.route.key,
    end: q.steps[q.steps.length - 1]!.qualification,
    picks: q.steps.flatMap((s) => (picks[s.qualification] ? [{ step: s.qualification, name: picks[s.qualification]! }] : [])),
    career: aim,
  });
  /** Takes an answer; the one that completes the path is kept, without a button to press. */
  const answer = (next: Answers, aim: string | null = null) => {
    setPast([...past, answers]);
    setAnswers(next);
    setCareer(aim);
    const q = nextQuestion(routes, next, has, listed);
    if (mine && q.kind === 'map') save(() => chooseGoal(goal(q, aim, next.picks)));
  };
  const restart = () => {
    setPast([]);
    setAnswers(NOTHING);
  };
  const show = (next: Open) => {
    setFailed(false);
    setOpen(next);
  };

  const small = 'inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60 disabled:opacity-60';
  const outline = `${small} border border-line hover:border-navy`;
  const header = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 id="laluan-tajuk" className="text-xl font-semibold">{fieldName}</h2>
      <div className="flex flex-wrap items-center gap-2">
        {canSave && !mine && question?.kind === 'map' && <button type="button" disabled={saving} onClick={() => save(() => chooseGoal(goal(question, career)))} className={`${small} bg-navy text-white`}>{m.keep}</button>}
        {canSave && !mine && question?.kind !== 'map' && <button type="button" disabled={saving} onClick={() => save(() => chooseField(field))} className={`${small} bg-navy text-white`}>{m.keep}</button>}
        <FieldPicker t={t.picks} label={m.change} close={t.close} fields={fields} suggested={suggested} selected={field} choice={choice} className={outline} />
        {question?.kind === 'map' && asks(routes, listed) && <button type="button" onClick={restart} className={outline}>{m.changeRoute}</button>}
        {mine && <button type="button" disabled={choice.busy} onClick={choice.reset} className={`${small} text-muted hover:text-navy`}>{m.reset}</button>}
      </div>
      {(failed || choice.failed) && <p role="alert" className="w-full text-sm text-bad-ink">{m.saveError}</p>}
    </div>
  );
  const card = 'flex flex-col gap-5 rounded-[22px] bg-white p-5 sm:p-6';
  if (!question)
    return (
      <section id="laluan" aria-labelledby="laluan-tajuk" className={card}>
        {header}
        <p className="text-sm">{m.noRoute}</p>
      </section>
    );

  if (question.kind !== 'map') {
    const a = t.ask;
    const back = past[past.length - 1];
    const heading = question.kind === 'route' ? (afterSpm ? a.afterSpm : a.route) : question.kind === 'programme' ? format(a[askFor(question.step)], { name: question.step.name }) : question.kind === 'after' ? format(a.after, { name: question.step.name }) : a.career;
    return (
      <section id="laluan" aria-labelledby="laluan-tajuk" className={card}>
        {header}
        <div className="mx-auto flex w-full max-w-md flex-col gap-4 py-4">
          <h3 ref={title} tabIndex={-1} className="text-balance text-center text-2xl font-semibold leading-tight outline-none">{heading}</h3>
          {question.kind === 'route' && (
            <ul className="flex flex-col gap-2">
              {routes.map((r) => {
                const first = r.steps.find((s) => s.qualification === r.key);
                return (
                  <li key={r.key}>
                    <Option name={r.name} note={first?.duration ?? null} onClick={() => answer({ ...NOTHING, route: r.key })}>
                      {r.tone === 'warn' && <Status tone="warn">{r.status}</Status>}
                    </Option>
                  </li>
                );
              })}
            </ul>
          )}
          {question.kind === 'programme' && (
            <>
              <ProgrammeList key={question.step.qualification} t={t} close={t.close} field={field} to={question.step.qualification} before={question.before ?? holds} beforeName={question.before && nameOf(question.before.qualification)} choices={choices[question.step.qualification]!} spmOnly={spmOnly && question.step.qualification === 'degree'} onPick={(id) => answer({ ...answers, picks: { ...answers.picks, [question.step.qualification]: id } })} />
              <button type="button" onClick={() => answer({ ...answers, picks: { ...answers.picks, [question.step.qualification]: null } })} className={`${outline} justify-center`}>{a.unsure}</button>
            </>
          )}
          {question.kind === 'after' && !listed(question.step.qualification) && LISTED.includes(question.step.qualification) && <p className="text-center text-sm text-muted">{format(a.noList, { name: question.step.name })}</p>}
          {question.kind === 'after' && (
            <ul className="flex flex-col gap-2">
              <li><Option name={a.work} note={null} onClick={() => answer({ ...answers, end: question.step.qualification })} /></li>
              <li><Option name={a.study} note={question.next.name} onClick={() => answer({ ...answers, passed: answers.passed + 1 })} /></li>
            </ul>
          )}
          {question.kind === 'career' && (
            <>
              <CareerPanel t={t} careers={careers} tiers={tiersOf(question.step.qualification)} target={null} busy={false} failed={null} onChoose={(c) => answer({ ...answers, asked: true }, c)} />
              <button type="button" onClick={() => answer({ ...answers, asked: true })} className={`${outline} justify-center`}>{a.unsure}</button>
            </>
          )}
          {back && <button type="button" onClick={() => { setAnswers(back); setPast(past.slice(0, -1)); }} className={`${small} self-center text-muted hover:text-navy`}>{a.back}</button>}
        </div>
      </section>
    );
  }

  const { steps } = question;
  const end = steps[steps.length - 1]!.qualification;
  // A field whose careers are all listed under another qualification still shows them.
  const own = tiersOf(end).filter(has);
  const tiers: CareerTier[] = own.length ? own : ['degree', 'diploma', 'skills', 'senior'];
  const every = tiers.flatMap((k) => careers[k]);
  const aim = every.find((c) => c.label === career)?.title ?? null;
  const first = aim ? [] : every.slice(0, 2).map((c) => c.title);

  const pick = (q: Qualification, id: string | null) => {
    const picks = repick(question.route, answers.picks, q, id);
    const done = () => {
      setAnswers({ ...answers, picks });
      setOpen(null);
    };
    if (mine) save(() => chooseGoal(goal(question, career, picks)), done);
    else done();
  };

  /** One line under the panel's title: what to do there. */
  const say = (o: Open) => {
    if (o.kind === 'career') return every.length && canSave ? format(t.choices.career, { field: fieldName }) : fieldName;
    const q = o.step.qualification;
    if (choices[q]?.length && q in t.choices.of) return format(t.choices.of[q as keyof typeof t.choices.of], { field: fieldName });
    return undefined;
  };

  const before = open?.kind === 'step' ? (beforeOf(question.route, open.step.qualification, answers.picks, listed) ?? holds) : null;

  return (
    <>
      <section id="laluan" aria-labelledby="laluan-tajuk" className={card}>
        {header}
        <h3 ref={title} tabIndex={-1} className="text-sm text-muted outline-none">{m.hint}</h3>
        <Path t={m} label={format(m.label, { field: fieldName })} now={now} steps={steps} careers={first} aim={aim} pickOf={(q) => (listed(q) ? (nameOf(q) ?? m.pick) : null)} onOpen={show} />
        <Modal open={open !== null} onClose={() => setOpen(null)} side closeLabel={t.close} title={open?.kind === 'step' ? open.step.name : m.career} description={open && say(open)}>
          {open?.kind === 'step' && (
            <StepPanel
              t={t}
              step={open.step}
              why={open.step.qualification === 'degree' ? why : []}
              field={field}
              before={before}
              beforeName={before && nameOf(before.qualification)}
              choices={choices[open.step.qualification] ?? []}
              selected={pickOf(answers.picks, open.step.qualification) ?? null}
              busy={saving}
              failed={failed ? m.saveError : null}
              onPick={canSave ? (id) => pick(open.step.qualification, id) : undefined}
              spmOnly={spmOnly && open.step.qualification === 'degree'}
              careers={careers}
              explore={explore[open.step.qualification]}
            />
          )}
          {open?.kind === 'career' && (
            <CareerPanel
              t={t}
              careers={careers}
              tiers={tiers}
              target={career}
              busy={saving}
              failed={failed ? m.saveError : null}
              onChoose={canSave ? (c) => save(() => chooseGoal(goal(question, c)), () => { setCareer(c); setOpen(null); }) : undefined}
            />
          )}
        </Modal>
      </section>
      {end === 'degree' ? degreeNotes : diplomaNotes}
    </>
  );
}

const STREAMED: readonly Qualification[] = ['stpm', 'matriculation'];
const COURSES: readonly Qualification[] = ['skm', 'dkm', 'svm', 'dvm', 'vocational_college'];
const askFor = ({ qualification: q }: StepView) => (STREAMED.includes(q) ? 'stream' : COURSES.includes(q) ? 'course' : q === 'upper_secondary' ? 'package' : 'programme');

function Option({ name, note, onClick, children }: { name: string; note: string | null; onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-[16px] border-2 border-line px-4 py-2 text-left transition-colors hover:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-semibold">{name}</span>
        {note && <span className="text-xs text-muted">{note}</span>}
      </span>
      {children}
      <Chevron />
    </button>
  );
}

const box = 'relative flex w-full min-h-14 items-center gap-2 rounded-[16px] border-2 px-4 py-2.5 lg:min-h-24';
const stop = 'text-left transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60 motion-reduce:hover:translate-y-0';

/** The chosen path as stops on one yellow line: from top to bottom on a phone, from left to right on wide screens. */
function Path({ t, label, now, steps, careers, aim, pickOf, onOpen }: { t: MapWords['map']; label: string; now: string; steps: StepView[]; careers: string[]; aim: string | null; pickOf: (q: Qualification) => string | null; onOpen: (open: Open) => void }) {
  const line = 'absolute rounded-full bg-yellow left-1/2 top-full h-5 w-1 -translate-x-1/2 lg:left-full lg:top-1/2 lg:h-1 lg:w-8 lg:translate-x-0 lg:-translate-y-1/2';
  const item = 'relative flex min-w-0 lg:flex-1';
  return (
    <ol aria-label={label} className="flex flex-col gap-5 lg:flex-row lg:items-stretch lg:gap-8">
      <li className={item}>
        <div className={`${box} border-navy bg-navy text-white lg:flex-col lg:justify-center lg:gap-0.5 lg:text-center`}>
          <Image src="/illustrations/rimau-waving.png" alt="" width={48} height={48} />
          <span className="text-[15px] font-semibold leading-tight">{now}</span>
        </div>
        <span aria-hidden className={line} />
      </li>
      {steps.map((s) => (
        <li key={s.qualification} className={item}>
          <button type="button" aria-label={format(t.open, { name: s.name })} onClick={() => onOpen({ kind: 'step', step: s })} className={`${box} border-navy bg-white ${stop}`}>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-[15px] font-semibold leading-tight">{s.name}</span>
              {pickOf(s.qualification) && <span className="line-clamp-3 text-xs leading-snug">{pickOf(s.qualification)}</span>}
            </span>
            <Chevron />
          </button>
          <span aria-hidden className={line} />
        </li>
      ))}
      <li className={item}>
        <button type="button" onClick={() => onOpen({ kind: 'career' })} className={`${box} border-yellow bg-cream ${stop}`}>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[15px] font-semibold leading-tight">{t.career}</span>
            {aim && <span className="line-clamp-3 text-sm font-medium leading-snug"><span aria-hidden>✓ </span>{aim}</span>}
            {careers.map((c) => <span key={c} className="line-clamp-2 text-xs leading-snug">{c}</span>)}
          </span>
          <Chevron />
        </button>
      </li>
    </ol>
  );
}
