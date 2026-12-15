import Link from 'next/link';
import type { ReactNode } from 'react';
import { TONE_MARK, TONE_TEXT, focusRing, type Tone } from './ui';

/** Charts of the admin panel, drawn with the same five tones as the status chips. Every figure is also written out. */

export interface Part {
  label: string;
  value: number;
  tone: Tone;
  href?: string;
}

/** Parts of a whole on one bar. Very small parts keep a visible sliver. */
export function StackBar({ parts, label, thick = false }: { parts: Part[]; label: string; thick?: boolean }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <div role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.value}`).join(', ')}`} className={`flex w-full gap-0.5 overflow-hidden rounded-full bg-idle-soft ${thick ? 'h-4' : 'h-2'}`}>
      {total > 0 && parts.filter((p) => p.value > 0).map((p) => <span key={p.label} className={`bar-grow min-w-1.5 ${TONE_MARK[p.tone]}`} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
    </div>
  );
}

/** The bar's parts in words: a colour mark, the figure and its name, each opening its list. */
export function PartsLegend({ parts }: { parts: Part[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-2 gap-y-1 sm:flex sm:flex-wrap sm:gap-x-1">
      {parts.map((p) => {
        const inner = (
          <>
            <span aria-hidden className={`size-2.5 shrink-0 rounded-[3px] ${TONE_MARK[p.tone]}`} />
            <span className={`text-[20px] font-bold leading-none tabular-nums ${p.value ? '' : 'text-muted'}`}>{p.value}</span>
            <span className="truncate text-[13px] text-muted">{p.label}</span>
          </>
        );
        const look = 'flex items-center gap-2 rounded-[10px] px-2.5 py-2';
        return (
          <li key={p.label} className="min-w-0">
            {p.href ? (
              <Link href={p.href} className={`${look} transition-colors duration-150 hover:bg-bg ${focusRing}`}>
                {inner}
              </Link>
            ) : (
              <span className={look}>{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** One share of a whole as a ring, with the figure in the middle. */
export function Ring({ value, total, tone = 'ok', size = 132, children, label }: { value: number; total: number; tone?: Tone; size?: number; children?: ReactNode; label: string }) {
  const stroke = Math.max(6, Math.round(size / 11));
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const share = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <div role="img" aria-label={label} className="relative shrink-0" style={{ width: size, height: size }}>
      <svg aria-hidden viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-idle-soft" />
        {share > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${length * share} ${length}`} stroke="currentColor" className={TONE_TEXT[tone]} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/** A share of a whole that never says 100% while something is still missing. */
export const percent = (value: number, total: number) => (total === 0 ? 0 : value >= total ? 100 : Math.min(99, Math.round((value / total) * 100)));

/** A thin bar for one value between 0 and `max`. */
export function Meter({ value, max, tone = 'info', label }: { value: number; max: number; tone?: Tone; label: string }) {
  return (
    <span role="img" aria-label={label} className="block h-1.5 w-full overflow-hidden rounded-full bg-idle-soft">
      <span className={`bar-grow block h-full rounded-full ${TONE_MARK[tone]}`} style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%` }} />
    </span>
  );
}
