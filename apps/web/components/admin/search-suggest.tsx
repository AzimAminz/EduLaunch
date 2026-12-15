'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { AdminIcon } from './icons';

export interface Suggestion {
  text: string;
  /** What the text is ("Programme"), shown at the end of the line. */
  kind: string;
}

/** The part of a suggestion that was typed, in bold. */
function Matched({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <strong className="font-bold">{text.slice(at, at + q.length)}</strong>
      {text.slice(at + q.length)}
    </>
  );
}

/**
 * A search field that filters as you type and suggests what can be found, from the first click (ARIA combobox).
 * Arrows and Enter choose a suggestion, Escape closes the list; typing freely always works.
 */
export function SearchSuggest({ value, onChange, onChoose, suggestions, label, hint, className = '' }: {
  value: string;
  onChange: (value: string) => void;
  /** Called as well when the text came from a suggestion. */
  onChoose?: () => void;
  suggestions: Suggestion[];
  label: string;
  /** One line above the suggestions: what can be typed here. */
  hint: string;
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const shown = open && suggestions.length > 0;

  const choose = (text: string) => {
    onChange(text);
    onChoose?.();
    setOpen(false);
    setActive(-1);
  };
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!shown) return setOpen(true);
      const n = suggestions.length;
      setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : (Math.max(i, 0) - 1 + n) % n));
    } else if (e.key === 'Enter') {
      const picked = shown ? suggestions[active] : undefined;
      if (picked) choose(picked.text);
      else setOpen(false);
    } else if (e.key === 'Escape' && shown) {
      // The first Escape closes the list; the next one clears the field (the browser's own behaviour).
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className={`relative ${className}`}>
      <label className="flex h-11 items-center gap-2.5 rounded-[10px] border border-line bg-white px-3.5 text-muted transition-colors focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/15 lg:h-10">
        <AdminIcon name="search" size={16} />
        <span className="sr-only">{label}</span>
        <input
          type="search"
          role="combobox"
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
          autoComplete="off"
          value={value}
          placeholder={label}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          className="min-w-0 flex-1 bg-transparent text-sm text-navy outline-none placeholder:text-muted"
        />
      </label>
      {shown && (
        // Pressing here must not take focus from the field, which would close the list before the click.
        <div onMouseDown={(e) => e.preventDefault()} className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-line bg-white shadow-lg">
          <p className="border-b border-line px-3.5 py-2 text-[12px] text-muted">{hint}</p>
          <ul id={`${id}-list`} role="listbox" aria-label={label} className="py-1">
            {suggestions.map((s, i) => (
              <li
                key={`${s.kind}:${s.text}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                onClick={() => choose(s.text)}
                onMouseEnter={() => setActive(i)}
                className={`flex min-h-10 cursor-pointer items-center gap-3 px-3.5 py-1.5 text-sm text-navy ${i === active ? 'bg-blue' : ''}`}
              >
                <span className="min-w-0 flex-1 truncate">
                  <Matched text={s.text} query={value} />
                </span>
                <span className="shrink-0 text-[12px] text-muted">{s.kind}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
