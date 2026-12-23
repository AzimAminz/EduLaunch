'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';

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
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((x) => !x)}
        onFocus={() => setOpen(true)}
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
