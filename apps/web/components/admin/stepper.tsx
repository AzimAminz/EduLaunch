'use client';

import { AdminIcon } from './icons';
import { focusRing } from './ui';

/**
 * Where a piece of work stands, or the steps of a form. Done steps carry a tick, the current one is filled. On a
 * phone only the current step keeps its name. With `onStep` the steps can be pressed; `from` is the first that can.
 */
export function Stepper({ labels, step, onStep, from = 0, label }: { labels: readonly string[]; step: number; onStep?: (index: number) => void; from?: number; label?: string }) {
  return (
    <ol aria-label={label} className="flex min-w-0 items-center gap-2">
      {labels.map((name, i) => {
        const now = i === step;
        const done = i < step;
        const inner = (
          <>
            <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold tabular-nums ${done ? 'bg-ok text-white' : now ? 'bg-navy text-white' : 'bg-idle-soft text-idle-ink'}`}>
              {done ? <AdminIcon name="check" size={13} /> : i + 1}
            </span>
            <span className={`truncate text-[13px] font-semibold ${now ? 'text-navy' : 'sr-only text-muted sm:not-sr-only'}`}>{name}</span>
          </>
        );
        return (
          <li key={name} aria-current={now ? 'step' : undefined} className={`flex items-center gap-2 ${now ? 'min-w-0' : 'flex-none'}`}>
            {i > 0 && <span aria-hidden className={`h-0.5 w-4 shrink-0 rounded-full sm:w-7 ${i <= step ? 'bg-ok' : 'bg-line'}`} />}
            {onStep && i >= from ? (
              // A key per step, so React never turns one step's button into another.
              <button key={`step-${i}`} type="button" onClick={() => onStep(i)} className={`-m-1 flex min-h-10 min-w-0 items-center gap-2 rounded-[10px] p-1 pr-2 transition-colors duration-150 hover:bg-bg ${focusRing}`}>
                {inner}
              </button>
            ) : (
              <span className="flex min-w-0 items-center gap-2">{inner}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
