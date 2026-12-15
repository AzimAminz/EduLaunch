'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AdminIcon } from './icons';
import { iconButtonClass } from './ui';

/**
 * "⋯": the less common and the risky actions, kept out of the way of the main one. Closes on Escape, on a press
 * outside and after a choice. The children are `MenuItem`s.
 */
export function Menu({ label, children, up = false }: { label: string; children: ReactNode; /** Opens upwards, for a bar at the bottom of the screen. */ up?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button ref={trigger} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)} className={`${iconButtonClass} border border-line bg-white`}>
        <AdminIcon name="more" size={18} />
      </button>
      {open && (
        <div role="menu" aria-label={label} onClick={() => setOpen(false)} className={`pop-open absolute right-0 z-30 ${up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} flex min-w-[220px] flex-col rounded-[12px] border border-line bg-white p-1.5 shadow-[0_12px_32px_rgba(20,39,71,0.16)]`}>
          {children}
        </div>
      )}
    </div>
  );
}

export const menuItemClass = (danger = false) =>
  `flex min-h-10 w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-none disabled:opacity-50 ${danger ? 'text-bad-ink hover:bg-bad-soft focus-visible:bg-bad-soft' : 'text-navy hover:bg-bg focus-visible:bg-bg'}`;
