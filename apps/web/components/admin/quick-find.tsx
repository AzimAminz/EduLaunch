'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { findInCatalogue, type FindResult } from '@/lib/admin/find-actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { AdminIcon, type AdminIconName } from './icons';
import { STATUS_TONE, TONE_MARK } from './ui';

export interface FindPage {
  href: string;
  label: string;
  icon: AdminIconName;
}

interface Entry extends FindPage {
  group: string;
  note?: string | null;
  mark?: string;
}

const EMPTY: FindResult = { institutions: [], programmes: [] };

/**
 * The quick search (⌘K or Ctrl K): type a programme, an institution, a page or an action and press Enter. Mounted
 * only while open, so each opening starts empty.
 */
export function QuickFind({ locale, pages, actions, t, onClose }: { locale: Locale; pages: FindPage[]; actions: FindPage[]; t: Dictionary['admin']['find']; onClose: () => void }) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ for: string; result: FindResult }>({ for: '', result: EMPTY });
  const [at, setAt] = useState(0);
  const query = text.trim();
  const searching = query.length >= 2 && found.for !== query;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    input.current?.focus();
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = '';
      before?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (query.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      findInCatalogue(locale, query)
        .catch(() => EMPTY)
        .then((result) => current && setFound({ for: query, result }));
    }, 220);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, locale]);

  const base = `/${locale}/admin`;
  const matches = (x: FindPage) => !query || x.label.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale));
  const result = query.length >= 2 ? found.result : EMPTY;
  const entries: Entry[] = [
    ...result.programmes.map((p) => ({ href: `${base}/program/${p.id}`, label: p.name, note: p.institutionName, icon: 'programme' as const, group: t.programmes, mark: TONE_MARK[STATUS_TONE[p.status]] })),
    ...(result.programmes.length ? [{ href: `${base}/program?q=${encodeURIComponent(query)}`, label: format(t.all, { query }), icon: 'search' as const, group: t.programmes }] : []),
    ...result.institutions.map((i) => ({ href: `${base}/institusi/${i.id}`, label: i.name, note: i.shortName, icon: 'building' as const, group: t.institutions })),
    ...pages.filter(matches).map((p) => ({ ...p, group: t.pages })),
    ...actions.filter(matches).map((p) => ({ ...p, group: t.actions })),
  ];
  const active = Math.min(at, Math.max(0, entries.length - 1));
  const open = (entry?: Entry) => {
    if (!entry) return;
    onClose();
    router.push(entry.href);
  };
  const move = (step: number) => {
    const next = entries.length ? (active + step + entries.length) % entries.length : 0;
    setAt(next);
    list.current?.querySelector(`[data-n="${next}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-start justify-center p-3 pt-[8vh] sm:pt-[14vh]" data-lenis-prevent>
      <div aria-hidden className="absolute inset-0 bg-navy/45" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={t.open} className="pop-open relative flex max-h-[72vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[16px] bg-white text-navy shadow-2xl">
        <label className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4">
          <AdminIcon name={searching ? 'spinner' : 'search'} size={18} className="text-muted" />
          <span className="sr-only">{t.placeholder}</span>
          <input
            ref={input}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAt(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                move(e.key === 'ArrowDown' ? 1 : -1);
              } else if (e.key === 'Enter' && !searching) {
                e.preventDefault();
                open(entries[active]);
              } else if (e.key === 'Escape') onClose();
              else if (e.key === 'Tab') e.preventDefault(); // the list is walked with the arrows; focus stays here
            }}
            role="combobox"
            aria-expanded
            aria-controls={`${id}-list`}
            aria-activedescendant={entries.length ? `${id}-${active}` : undefined}
            placeholder={t.placeholder}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted"
          />
        </label>
        <div ref={list} id={`${id}-list`} role="listbox" aria-label={t.open} className="flex-1 overflow-y-auto p-2">
          {entries.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted">{searching ? t.searching : format(t.none, { query })}</p>}
          {entries.map((entry, n) => (
            <div key={`${entry.group}:${entry.href}`}>
              {entry.group !== entries[n - 1]?.group && (
                <p aria-hidden className="px-3 pb-1 pt-3 text-[12px] font-medium text-muted first:pt-1">
                  {entry.group}
                </p>
              )}
              <div
                id={`${id}-${n}`}
                data-n={n}
                role="option"
                aria-selected={n === active}
                onPointerMove={() => n !== active && setAt(n)}
                onClick={() => open(entry)}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-sm ${n === active ? 'bg-info-soft' : ''}`}
              >
                <AdminIcon name={entry.icon} size={17} className="text-muted" />
                <span className="min-w-0 flex-1 truncate font-medium">{entry.label}</span>
                {entry.note && <span className="max-w-[40%] truncate text-[13px] text-muted">{entry.note}</span>}
                {entry.mark && <span aria-hidden className={`size-2 shrink-0 rounded-full ${entry.mark}`} />}
              </div>
            </div>
          ))}
        </div>
        <p className="hidden border-t border-line px-4 py-2 text-[12px] text-muted sm:block">{t.keys}</p>
      </div>
    </div>,
    document.body,
  );
}
