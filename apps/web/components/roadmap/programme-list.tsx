'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal } from '@/components/ui/modal';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { findNextProgrammes, type NextProgrammes } from '@/lib/roadmap/actions';
import type { Before } from '@/lib/roadmap/questions';
import type { Qualification, Standing } from '@/lib/roadmap/types';
import { TONES } from '@/lib/roadmap/view';
import { Chevron, DOT } from './status';

/** A programme, course or stream by name, whichever institutions teach it; a skills course has no page to open. */
export interface Choice {
  /** Its published (Malay) name, the same in both languages: what is saved. */
  id: string;
  name: string;
  href?: string;
  standing: Extract<Standing, 'eligible' | 'almost' | 'not_yet'> | null;
  /** A short fact beside the name ("20 daripada 22 ijazah"). */
  note?: string;
}
export type Choices = Partial<Record<Qualification, Choice[]>>;

type Words = Pick<Dictionary['roadmap'], 'choices' | 'standing' | 'next'>;

export const ORDER = ['eligible', 'almost', 'not_yet', null] as const;
/** A longer list opens as this many suggestions, the rest under a tap. */
const SHOWN = 5;
export const fold = 'flex min-h-11 w-fit cursor-pointer items-center text-sm font-semibold underline underline-offset-4';

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60';

/** What follows on from the earlier choice; null while it is being worked out. A failure only leaves the list in its own order. */
function useNext(field: string, before: Before | null, to: Qualification): NextProgrammes | null {
  const key = before && `${field}|${before.qualification}|${before.pick ?? ''}|${to}`;
  const [found, setFound] = useState<{ key: string; next: NextProgrammes } | null>(null);
  const from = before?.qualification;
  const name = before?.pick ?? null;
  useEffect(() => {
    if (!key || !from) return;
    let gone = false;
    findNextProgrammes({ field, from, name, to })
      .catch(() => NONE)
      .then((next) => {
        if (!gone) setFound({ key, next });
      });
    return () => {
      gone = true;
    };
  }, [key, field, from, name, to]);
  if (!key) return NONE;
  return found?.key === key ? found.next : null;
}
const NONE: NextProgrammes = { close: [], refused: [], after: null };

/**
 * The programmes of one step, all of the chosen field. A long list opens as a few suggestions (what follows on from the
 * earlier choice, or what the student can enter, in the order the service ranks them); all of them, with a search, open
 * in a panel at the side, or in place when the list is already in one. With `onPick` a name is an answer, and its page in Teroka opens from the arrow beside it.
 */
export function ProgrammeList({ t, field, to, before, beforeName, choices, spmOnly, selected, busy = false, onPick, close: closeLabel }: {
  t: Words;
  field: string;
  to: Qualification;
  before: Before | null;
  /** What was chosen there, in the reader's language. */
  beforeName: string | null;
  choices: Choice[];
  /** The list is judged on the SPM results alone, and its headings say so. */
  spmOnly: boolean;
  selected?: string | null;
  busy?: boolean;
  onPick?: (id: string | null) => void;
  /** Label of the side panel's close button; without it the list is in a panel already and opens in place. */
  close?: string;
}) {
  const [all, setAll] = useState(false);
  const next = useNext(field, before, to);
  if (!next) return <p role="status" className="py-3 text-sm text-muted">{t.next.finding}</p>;
  const names = spmOnly ? t.choices.spm : t.standing;
  const open = choices.filter((c) => !next.refused.includes(c.id));
  const refused = choices.length - open.length;
  const close = next.close.flatMap((id) => open.find((c) => c.id === id) ?? []);
  const rest = open.filter((c) => !close.includes(c));
  const rows = { t, selected, busy, onPick };
  const groups = (list: Choice[]) =>
    ORDER.map((standing) => {
      const part = list.filter((c) => c.standing === standing);
      if (!part.length) return null;
      if (standing) return <Part key={standing} title={<><span aria-hidden className={`size-2 rounded-full ${DOT[TONES[standing]]}`} />{names[standing]}</>}><Rows {...rows} list={part} /></Part>;
      return close.length ? <Part key="open" title={t.next.rest}><Rows {...rows} list={part} /></Part> : <Rows key="open" {...rows} list={part} />;
    });
  // Suggested: what follows on from the earlier choice or, without one, the first the student can (almost) enter.
  // What they cannot enter is never called a suggestion.
  const reach = rest.filter((c) => c.standing === 'eligible' || c.standing === 'almost');
  const long = open.length > SHOWN;
  const first = close.length ? close : long ? (reach.length ? reach : rest).slice(0, SHOWN) : [];
  const later = open.filter((c) => !first.includes(c));
  const suggested = close.length > 0 || reach.length > 0;
  const closeTitle = format(t.next.close, { name: beforeName ?? next.after ?? '' });
  const full = (
    <Search t={t} list={open}>
      {(found) => {
        const top = close.filter((c) => found.includes(c));
        return (
          <>
            {top.length > 0 && <Part title={closeTitle}><Rows {...rows} list={top} names={names} /></Part>}
            {groups(found.filter((c) => !top.includes(c)))}
          </>
        );
      }}
    </Search>
  );
  if (!closeLabel && long && (all || later.some((c) => c.id === selected))) return full;
  return (
    <>
      {first.length > 0 && suggested && <Part title={close.length ? closeTitle : t.choices.suggested}><Rows {...rows} list={first} names={names} /></Part>}
      {first.length > 0 && !suggested && groups(first)}
      {!long && groups(later)}
      {long && later.length > 0 && <button type="button" aria-haspopup={closeLabel ? 'dialog' : undefined} onClick={() => setAll(true)} className={`${fold} rounded ${ring}`}>{format(t.choices.all, { n: later.length })}</button>}
      {closeLabel && <Modal open={all} onClose={() => setAll(false)} side closeLabel={closeLabel} title={t.choices.browse}>{full}</Modal>}
      {refused > 0 && before && <p className="text-xs text-muted">{format(t.next.refused, { n: refused, name: before.name })}</p>}
      {close.length > 0 && to === 'degree' && <p className="text-xs text-muted">{t.next.check}</p>}
    </>
  );
}

/** A search box over a list; finds a name in either language. */
function Search({ t, list, children }: { t: Words; list: Choice[]; children: (found: Choice[]) => ReactNode }) {
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = list.filter((c) => words.every((w) => `${c.name} ${c.id}`.toLowerCase().includes(w)));
  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t.choices.search}
        placeholder={t.choices.search}
        className="h-12 w-full shrink-0 rounded-[12px] border border-line px-4 text-base focus-visible:border-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/30"
      />
      {!found.length && <p role="status" className="text-sm text-muted">{t.choices.empty}</p>}
      {children(found)}
    </>
  );
}

export function Part({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="flex items-center gap-2 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

type RowProps = {
  t: Words;
  selected?: string | null;
  busy: boolean;
  onPick?: (id: string | null) => void;
  /** Says where the student stands on each row, when the heading does not. */
  names?: Record<Exclude<Choice['standing'], null>, string>;
};

function Rows({ list, ...row }: RowProps & { list: Choice[] }) {
  return <ul className={row.onPick ? 'flex flex-col gap-2' : 'flex flex-col divide-y divide-line'}>{list.map((c) => <li key={c.id}><Row choice={c} {...row} /></li>)}</ul>;
}

function Row({ choice: c, t, selected, busy, onPick, names }: RowProps & { choice: Choice }) {
  const text = (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-[15px] font-medium leading-snug">{c.name}</span>
      {c.note && <span className="text-xs text-muted">{c.note}</span>}
      {names && c.standing && <span className="flex items-center gap-1.5 text-xs text-muted"><span aria-hidden className={`size-2 rounded-full ${DOT[TONES[c.standing]]}`} />{names[c.standing]}</span>}
    </span>
  );
  if (onPick) {
    const on = c.id === selected;
    return (
      <div className={`flex items-stretch rounded-[14px] border-2 transition-colors ${on ? 'border-yellow bg-cream' : 'border-line hover:border-navy/40'}`}>
        <button type="button" aria-pressed={on} disabled={busy} onClick={() => onPick(on ? null : c.id)} className={`flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[12px] px-3 py-2 text-left disabled:opacity-60 ${ring}`}>
          <span aria-hidden className={`flex size-5 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${on ? 'border-yellow bg-yellow' : 'border-idle'}`}>{on ? '✓' : ''}</span>
          {text}
        </button>
        {c.href && (
          <Link href={c.href} aria-label={format(t.choices.see, { name: c.name })} className={`flex w-11 shrink-0 items-center justify-center rounded-[12px] hover:bg-navy/[0.04] ${ring}`}>
            <Chevron />
          </Link>
        )}
      </div>
    );
  }
  const row = 'flex min-h-12 items-center justify-between gap-3 rounded-[10px] px-2 py-2';
  if (!c.href) return <div className={row}>{text}</div>;
  return (
    <Link href={c.href} className={`${row} hover:bg-navy/[0.04] ${ring}`}>
      {text}
      <Chevron />
    </Link>
  );
}
