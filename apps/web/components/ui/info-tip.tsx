'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

/**
 * A small "i" beside a label that shows one short note: on hover, on focus, or on a tap (phones). The note is
 * linked to the button, so a screen reader reads it too. Escape or moving away closes it.
 */
export function InfoTip({ text }: { text: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const tipRef = useRef<HTMLSpanElement>(null);
  // Starts under the "i"; moved left as far as needed so it never runs off a narrow screen.
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!open || !tip) return;
    const anchor = tip.parentElement!.getBoundingClientRect().left - 8;
    setShift(Math.min(0, window.innerWidth - 12 - (anchor + tip.offsetWidth)));
  }, [open]);
  const rootRef = useRef<HTMLSpanElement>(null);
  // A tap elsewhere closes it (Safari on a phone does not move the focus, so blur alone is not enough).
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  // Only a real mouse opens it by hovering, and only the keyboard by focus: a tap also sends both of those before its
  // click, which then closed the note it had just opened.
  return (
    <span ref={rootRef} className="relative inline-flex" onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)} onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}>
      <button
        type="button"
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((x) => !x)}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        className="-m-1 flex size-7 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50"
      >
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11v5.5" />
          <path d="M12 7.5h.01" />
        </svg>
        <span className="sr-only">i</span>
      </button>
      <span
        ref={tipRef}
        id={id}
        role="tooltip"
        style={{ transform: `translateX(${shift}px)` }}
        className={`absolute -left-2 top-full z-30 mt-1.5 w-max max-w-[min(240px,calc(100vw-24px))] rounded-[8px] bg-navy px-3 py-2 text-[13px] font-medium leading-snug text-white shadow-lg ${open ? 'block' : 'hidden'}`}
      >
        {text}
      </span>
    </span>
  );
}
