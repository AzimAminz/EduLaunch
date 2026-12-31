'use client';

import Link from 'next/link';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { MAX_COMPARED } from '@/lib/compare/selection';
import { format, type Dictionary } from '@/lib/i18n/locale';

type T = Dictionary['saved']['compare'];
const Picks = createContext<{ picked: string[]; enough: boolean; toggle: (id: string) => void } | null>(null);

/**
 * Lets the student tick saved programmes and compare them. The ticks stay while they move between the list's pages, and
 * a small bar appears once something is ticked. A programme that is no longer saved drops out by itself.
 */
export function ComparePicker({ action, savedIds, t, children }: { action: string; savedIds: string[]; t: T; children: ReactNode }) {
  const [ticked, setTicked] = useState<string[]>([]);
  const picked = ticked.filter((id) => savedIds.includes(id));
  const toggle = (id: string) => setTicked(picked.includes(id) ? picked.filter((x) => x !== id) : picked.length < MAX_COMPARED ? [...picked, id] : picked);
  const ready = picked.length >= 2;
  const button = 'inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-[12px] text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow';
  return (
    <Picks.Provider value={{ picked, enough: savedIds.length >= 2, toggle }}>
      {children}
      {picked.length > 0 && (
        <div className="sticky bottom-4 z-20 flex max-w-full items-center gap-1 self-center rounded-[18px] bg-navy p-2 text-white shadow-lg">
          <button type="button" onClick={() => setTicked([])} className={`${button} px-4 text-white/70 hover:text-white`}>
            {t.clear}
          </button>
          {ready ? (
            <Link href={`${action}?p=${picked.join(',')}`} className={`${button} bg-yellow px-5 text-navy hover:bg-yellow/90`}>
              {format(t.go, { count: picked.length })}
            </Link>
          ) : (
            <span className={`${button} px-4`}>{t.oneMore}</span>
          )}
        </div>
      )}
    </Picks.Provider>
  );
}

/** The tick on one saved programme: not shown while there is nothing to compare it with, locked once three are ticked. */
export function CompareTick({ id, name, t }: { id: string; name: string; t: T }) {
  const picks = useContext(Picks);
  if (!picks?.enough) return null;
  const checked = picks.picked.includes(id);
  const disabled = !checked && picks.picked.length >= MAX_COMPARED;
  return (
    <label className={`relative z-10 -my-2.5 inline-flex h-11 shrink-0 items-center gap-2 text-[13px] font-medium ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={() => picks.toggle(id)} aria-label={format(t.tickName, { name })} className="peer sr-only" />
      <span aria-hidden className={`flex size-5 items-center justify-center rounded-[5px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-yellow ${checked ? 'border-navy bg-navy' : 'border-[#9aa3b2] bg-white'}`}>
        {checked && (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2.5 6.5l2.5 2.5 4.5-5.5" />
          </svg>
        )}
      </span>
      {t.tick}
    </label>
  );
}
