import type { ReactNode } from 'react';
import type { Tone } from '@/lib/roadmap/view';

const CHIP: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok-ink',
  info: 'bg-info-soft text-info-ink',
  warn: 'bg-warn-soft text-warn-ink',
  idle: 'bg-idle-soft text-idle-ink',
};
export const DOT: Record<Tone, string> = { ok: 'bg-ok', info: 'bg-info', warn: 'bg-warn', idle: 'bg-idle' };

/** A status in words, with a dot in its colour; the colour never stands alone. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${CHIP[tone]}`}>
      <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${DOT[tone]}`} />
      {children}
    </span>
  );
}

export const Chevron = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted">
    <path d="M9 6l6 6-6 6" />
  </svg>
);
