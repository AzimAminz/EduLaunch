import Link from 'next/link';
import type { ReactNode } from 'react';
import { format, type Dictionary } from '@/lib/i18n/locale';
import type { Qualification, Standing } from '@/lib/roadmap/types';
import { TONES, type Career, type CareerTier, type StepView } from '@/lib/roadmap/view';
import { Chevron, DOT, Status } from './status';

export type PanelWords = Pick<Dictionary['roadmap'], 'map' | 'choices' | 'detail' | 'careers' | 'streams' | 'standing'>;

/** A programme or course by name, whichever institutions teach it; a skills course has no page to open. */
export interface Choice {
  name: string;
  href?: string;
  standing: Extract<Standing, 'eligible' | 'almost' | 'not_yet'> | null;
  /** A short fact beside the name ("20 daripada 22 ijazah"). */
  note?: string;
  /** It does not lead to the chosen field: kept apart, under a tap. */
  other?: boolean;
}
export type Choices = Partial<Record<Qualification, Choice[]>>;

const ORDER = ['eligible', 'almost', 'not_yet', null] as const;
const CAREERS_SHOWN = 6;
/** Programmes under one heading before the rest are folded away. */
const CHOICES_SHOWN = 8;
/** Stops whose whole point is a list of programmes: an empty one is said, not left out. */
const LISTED: readonly Qualification[] = ['foundation', 'certificate', 'skm', 'dkm', 'svm', 'dvm', 'diploma', 'degree', 'vocational_college'];
const FURTHER_STUDY: readonly Qualification[] = ['foundation', 'matriculation', 'stpm', 'a_level', 'ib', 'stam'];

const fold = 'flex min-h-11 w-fit cursor-pointer items-center text-sm font-semibold underline underline-offset-4';

function Part({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="flex items-center gap-2 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** What a stop offers first, and its requirements and notes under a tap; a stop with nothing to choose shows those. */
export function StepPanel({ t, step, why, choices, spmOnly, careers, explore }: {
  t: PanelWords;
  step: StepView;
  why: string[];
  choices: Choice[];
  /** The list is judged on the SPM results alone, and its headings say so. */
  spmOnly: boolean;
  careers: Record<CareerTier, Career[]>;
  explore: string | undefined;
}) {
  const detail = <StepDetail t={t} step={step} why={why} careers={careers} href={explore} />;
  const list =
    choices.length ? <ChoiceList t={t} choices={choices} names={spmOnly ? t.choices.spm : t.standing} />
    : step.streams.length ? <StreamList streams={step.streams} />
    : LISTED.includes(step.qualification) ? <p className="text-sm">{t.choices.none}</p>
    : null;
  const work = step.work && step.qualification !== 'degree';
  // The list is already headed by where the student stands; the stop's own standing is said only when it differs: a
  // foundation they can enter, to degrees their SPM does not meet yet. Then the reason goes with it.
  const best = ORDER.find((o) => choices.some((c) => !c.other && c.standing === o)) ?? null;
  const differs = !spmOnly && best !== null && TONES[best] !== step.tone;
  const status = best === null || differs ? step.status : null;
  const standing = (status || work) && (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      {status && <Status tone={step.tone}>{status}</Status>}
      {work && <span>{t.map.work}</span>}
      {differs && step.position.length > 0 && <span className="w-full">{step.position[step.position.length - 1]}</span>}
    </p>
  );
  if (!list) return <>{standing}{detail}</>;
  return (
    <>
      {standing}
      {/* Takes the focus instead of the search box, which would open the keyboard over the list on a phone. */}
      <div data-autofocus tabIndex={-1} className="flex flex-col gap-4 outline-none">{list}</div>
      {choices.length > 0 && (step.qualification === 'skm' || step.qualification === 'dkm') && <p className="text-xs text-muted">{t.choices.skillsSource}</p>}
      <details className="border-t border-line pt-2">
        <summary className={fold}>{t.choices.more}</summary>
        <div className="pt-2">{detail}</div>
      </details>
    </>
  );
}

function ChoiceList({ t, choices, names }: { t: PanelWords; choices: Choice[]; names: Record<'eligible' | 'almost' | 'not_yet', string> }) {
  const main = choices.filter((c) => !c.other);
  const others = choices.filter((c) => c.other);
  return (
    <>
      {ORDER.map((standing) => {
        const list = main.filter((c) => c.standing === standing);
        if (!list.length) return null;
        return standing ? <Part key={standing} title={<><span aria-hidden className={`size-2 rounded-full ${DOT[TONES[standing]]}`} />{names[standing]}</>}><Rows t={t} list={list} /></Part> : <Rows key="open" t={t} list={list} />;
      })}
      {others.length > 0 && (
        <details>
          <summary className={fold}>{format(t.choices.others, { n: others.length })}</summary>
          <Rows t={t} list={others} all />
        </details>
      )}
    </>
  );
}

function Rows({ t, list, all = false }: { t: PanelWords; list: Choice[]; all?: boolean }) {
  const rest = all ? [] : list.slice(CHOICES_SHOWN);
  const rows = (part: Choice[]) => <ul className="flex flex-col divide-y divide-line">{part.map((c) => <li key={`${c.name}|${c.href ?? c.note}`}><Row choice={c} /></li>)}</ul>;
  return (
    <>
      {rows(rest.length ? list.slice(0, CHOICES_SHOWN) : list)}
      {rest.length > 0 && (
        <details>
          <summary className={fold}>{format(t.choices.all, { n: rest.length })}</summary>
          {rows(rest)}
        </details>
      )}
    </>
  );
}

function Row({ choice: c }: { choice: Choice }) {
  const row = 'flex min-h-12 items-center justify-between gap-3 rounded-[10px] px-2 py-2';
  const text = (
    <span className="flex min-w-0 flex-col">
      <span className="text-[15px] font-medium">{c.name}</span>
      {c.note && <span className="text-xs text-muted">{c.note}</span>}
    </span>
  );
  if (!c.href) return <div className={row}>{text}</div>;
  return (
    <Link href={c.href} className={`${row} hover:bg-navy/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60`}>
      {text}
      <Chevron />
    </Link>
  );
}

const StreamList = ({ streams }: { streams: StepView['streams'] }) => (
  <ul className="flex flex-col divide-y divide-line">
    {streams.map((s) => (
      <li key={s.name} className="flex min-h-12 items-center justify-between gap-3 px-2 py-2">
        <span className="text-[15px] font-medium">{s.name}</span>
        <span className="text-sm text-muted">{s.count}</span>
      </li>
    ))}
  </ul>
);

function StepDetail({ t, step, why, careers, href }: { t: PanelWords; step: StepView; why: string[]; careers: Record<CareerTier, Career[]>; href: string | undefined }) {
  const d = t.detail;
  return (
    <div className="flex flex-col gap-5 text-sm leading-relaxed">
      {why.length > 0 && <Part title={d.why}>{why.map((r) => <p key={r}>{r}</p>)}</Part>}
      <Part title={d.what}>
        <p>{step.what}</p>
        {step.duration && <p className="text-muted">{d.duration}: {step.duration}</p>}
      </Part>
      {step.position.length > 0 && (
        <Part title={d.position}>
          {step.position.map((p) => <p key={p}>{p}</p>)}
        </Part>
      )}
      {step.requirements.length > 0 && (
        <Part title={d.requirements}>
          <p className="text-xs text-muted">{d.requirementsNote}</p>
          <ul className="flex flex-col gap-1.5">
            {step.requirements.map((r) => (
              <li key={r.text} className="flex items-start gap-2">
                <span aria-hidden className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${r.met ? 'bg-ok-soft text-ok-ink' : 'bg-warn-soft text-warn-ink'}`}>{r.met ? '✓' : '!'}</span>
                <span><span className="sr-only">{r.met ? d.met : d.unmet}: </span>{r.text}</span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {step.notes.length > 0 && (
        <Part title={d.notes}>
          <ul className="flex list-disc flex-col gap-1 pl-5">{step.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </Part>
      )}
      <Part title={d.next}><p>{step.next}</p></Part>
      {step.tier && step.tier !== 'degree' && careers[step.tier].length > 0 && (
        <Part title={d.work}><ul className="flex list-disc flex-col gap-1 pl-5">{careers[step.tier].slice(0, 5).map((c) => <li key={c.code}>{c.title}</li>)}</ul></Part>
      )}
      {FURTHER_STUDY.includes(step.qualification) && <p className="rounded-[12px] bg-cream p-3">{d.noWork}</p>}
      {href && (
        <Link href={href} className="inline-flex h-11 w-fit items-center rounded-[12px] border border-navy px-4 font-semibold hover:bg-navy/[0.04]">
          {d.programmes}
        </Link>
      )}
    </div>
  );
}

/** Careers of the field by the qualification they start from; one of them can be made the student's target. */
export function CareerPanel({ t, careers, tiers: wanted, target, busy, failed, onChoose }: {
  t: PanelWords;
  careers: Record<CareerTier, Career[]>;
  /** The tiers that fit the student's path, in order. */
  tiers: CareerTier[];
  /** The saved career, by its Malay title. */
  target: string | null;
  busy: boolean;
  failed: string | null;
  /** Null takes the target away. Undefined while looking at a path that is not the student's own. */
  onChoose: ((career: string | null) => void) | undefined;
}) {
  const tiers = wanted.filter((k) => careers[k].length);
  if (!tiers.length) return <p className="text-sm text-muted">{t.careers.empty}</p>;
  const row = (c: Career) => <li key={c.code}><CareerRow t={t.careers} career={c} on={c.label === target} busy={busy} onChoose={onChoose} /></li>;
  return (
    <div data-autofocus tabIndex={-1} className="flex flex-col gap-5 outline-none">
      {failed && <p role="alert" className="text-sm text-bad-ink">{failed}</p>}
      {tiers.map((k) => {
        const rest = careers[k].slice(CAREERS_SHOWN);
        return (
          <Part key={k} title={t.careers.tiers[k]}>
            <ul className="flex flex-col gap-2">{careers[k].slice(0, CAREERS_SHOWN).map(row)}</ul>
            {rest.length > 0 && (
              <details open={rest.some((c) => c.label === target)}>
                <summary className={fold}>{format(t.careers.more, { n: rest.length })}</summary>
                <ul className="flex flex-col gap-2 pt-1">{rest.map(row)}</ul>
              </details>
            )}
          </Part>
        );
      })}
      <p className="text-xs text-muted">{t.careers.source}</p>
    </div>
  );
}

function CareerRow({ t, career: c, on, busy, onChoose }: { t: PanelWords['careers']; career: Career; on: boolean; busy: boolean; onChoose: ((career: string | null) => void) | undefined }) {
  const text = (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-[15px] font-medium leading-snug">{c.title}</span>
      {(c.salary !== null || c.critical) && (
        <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {c.salary !== null && format(t.salary, { amount: c.salary.toLocaleString('en-MY') })}
          {c.critical && <Status tone="ok">{t.critical}</Status>}
        </span>
      )}
    </span>
  );
  const box = 'flex min-h-12 w-full items-center gap-3 rounded-[14px] border-2 px-3 py-2 text-left';
  if (!onChoose) return <div className={`${box} border-line`}>{text}</div>;
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={busy}
      onClick={() => onChoose(on ? null : c.label)}
      className={`${box} transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60 disabled:opacity-60 ${on ? 'border-yellow bg-cream' : 'border-line hover:border-navy/40'}`}
    >
      <span aria-hidden className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${on ? 'border-yellow bg-yellow' : 'border-idle'}`}>{on ? '✓' : ''}</span>
      {text}
      {on && <span className="shrink-0 text-xs font-semibold">{t.chosen}</span>}
    </button>
  );
}
