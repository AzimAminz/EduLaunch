import type { ReactNode } from 'react';

/**
 * Charts of the statistics page. Dark blue marks the answer, lighter blues the rest, yellow only what still has to be
 * verified. Every value is also written out; a null value stands for fewer than five students and has no mark.
 */
export type Share = number | null;

export interface Bar {
  key: string;
  label: string;
  value: Share;
}

/** A phone shows the first rows of a ranked chart; the rest is on wider screens and in the export. */
const PHONE_ROWS = 5;

/** Ranked bars on a 0–100% scale, the one that answers the question in the darkest blue. */
export function RankedBars({ bars, topKey, few, label }: { bars: Bar[]; topKey?: string; few: string; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-1 flex-col justify-between gap-2.5">
      {bars.map((b, i) => {
        const isTop = b.key === topKey;
        return (
          <li key={b.key} className={`${i >= PHONE_ROWS ? 'max-sm:hidden' : ''} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,190px)_minmax(0,1fr)_52px]`}>
            <span className={`text-sm leading-tight ${isTop ? 'font-semibold' : ''}`}>{b.label}</span>
            <Value value={b.value} few={few} strong={isTop} className="sm:order-last" />
            <span aria-hidden className="col-span-2 block h-3.5 rounded-r-[4px] bg-idle-soft sm:col-span-1 sm:h-5">
              {!!b.value && <span className={`bar-grow block h-full rounded-r-[4px] ${isTop ? 'bg-info-ink' : 'bg-[#8fb0f0]'}`} style={{ width: `${b.value}%` }} />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Value({ value, few, strong = false, className = '' }: { value: Share; few: string; strong?: boolean; className?: string }) {
  if (value === null)
    return (
      <span title={few} className={`text-right text-[13px] text-muted ${className}`}>
        &lt;5<span className="sr-only"> ({few})</span>
      </span>
    );
  return <span className={`text-right tabular-nums ${strong ? 'text-[17px] font-bold' : 'text-sm font-semibold'} ${className}`}>{value}%</span>;
}

export interface Segment {
  key: string;
  label: string;
  value: Share;
  /** Background, and the text colour that reads on it. */
  look: string;
}

/** One whole per row, split into the same parts, with the share written inside the parts wide enough for it. */
export function PartsRow({ label, parts, strong = false }: { label: string; parts: Segment[]; strong?: boolean }) {
  // What is left belongs to parts of fewer than five students: drawn, never numbered.
  const rest = Math.max(0, 100 - parts.reduce((n, p) => n + (p.value ?? 0), 0));
  const hidden = parts.some((p) => p.value === null) ? rest : 0;
  return (
    <li className="flex flex-col gap-1">
      <span className={`text-sm leading-tight ${strong ? 'font-semibold' : ''}`}>{label}</span>
      <span role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.value === null ? '<5' : `${p.value}%`}`).join(', ')}`} className="flex h-7 gap-0.5 overflow-hidden rounded-[6px]">
        {parts.map((p) =>
          p.value ? (
            <span key={p.key} title={`${p.label}: ${p.value}%`} className={`flex min-w-1 items-center justify-center text-[13px] font-semibold tabular-nums ${p.look}`} style={{ flexGrow: p.value, flexBasis: 0 }}>
              {p.value >= 12 && `${p.value}%`}
            </span>
          ) : null,
        )}
        {hidden > 0 && <span className="min-w-1 bg-idle-soft" style={{ flexGrow: hidden, flexBasis: 0 }} />}
      </span>
    </li>
  );
}

export function Legend({ items }: { items: Array<{ label: string; look: string }> }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span aria-hidden className={`size-3 rounded-[3px] ${i.look}`} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Ten people, the first `n` of them marked: a share people can picture. */
export function People({ n, label }: { n: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex max-w-[340px] justify-between gap-1">
      {Array.from({ length: 10 }, (_, i) => (
        <svg key={i} aria-hidden viewBox="0 0 20 44" className={`h-11 sm:h-12 ${i < n ? 'fill-info-ink' : 'fill-[#cfdcf7]'}`}>
          <circle cx="10" cy="6" r="5.5" />
          <path d="M5 13h10a4 4 0 0 1 4 4v10a2 2 0 0 1-4 0v14a2.300 2.300 0 0 1-4.600 0V30h-.8v11a2.300 2.300 0 0 1-4.600 0V27a2 2 0 0 1-4 0V17a4 4 0 0 1 4-4Z" />
        </svg>
      ))}
    </div>
  );
}

/** Two groups side by side for each row. */
export function PairedBars({ rows, first, second, few }: { rows: Array<{ key: string; label: string; first: Share; second: Share }>; first: string; second: string; few: string }) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r, i) => (
        <li key={r.key} className={`${i >= PHONE_ROWS - 1 ? 'max-sm:hidden' : ''} grid gap-1 sm:grid-cols-[minmax(0,190px)_minmax(0,1fr)] sm:items-center sm:gap-x-3`}>
          <span className="text-sm leading-tight">{r.label}</span>
          <span className="flex flex-col gap-0.5">
            {([[first, r.first, 'bg-info-ink'], [second, r.second, 'bg-[#8fb0f0]']] as const).map(([name, value, look]) => (
              <span key={name} title={`${name}: ${value === null ? few : `${value}%`}`} className="grid grid-cols-[minmax(0,1fr)_44px] items-center gap-2">
                <span className="sr-only">{name}</span>
                <span aria-hidden className="block h-3">
                  {!!value && <span className={`bar-grow block h-full rounded-r-[4px] ${look}`} style={{ width: `${value}%` }} />}
                </span>
                <Value value={value} few={few} className="text-[13px]" />
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A share as a ring: eligible in blue, then the part still to be verified in yellow. */
export function Donut({ value, second, label, children }: { value: Share; second: Share; label: string; children: ReactNode }) {
  const SIZE = 112;
  const stroke = 15;
  const r = (SIZE - stroke) / 2;
  const length = 2 * Math.PI * r;
  const arc = (from: number, share: number, look: string) =>
    share > 0 && <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" strokeWidth={stroke} strokeDasharray={`${(length * share) / 100} ${length}`} strokeDashoffset={(-length * from) / 100} className={look} />;
  return (
    <div role="img" aria-label={label} className="relative size-[84px] sm:size-[112px]">
      <svg aria-hidden viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full -rotate-90">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-idle-soft" />
        {arc(0, value ?? 0, 'stroke-info')}
        {arc(value ?? 0, second ?? 0, 'stroke-warn')}
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[18px] font-bold tabular-nums sm:text-[22px]">{children}</span>
    </div>
  );
}

/** Two measures of the same rows back to back, each on its own scale and always written out. */
export function Butterfly({ rows, left, right, few, topKey }: { rows: Array<{ key: string; label: string; left: Share; right: number }>; left: string | null; right: string; few: string; topKey?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.right));
  const maxLeft = Math.max(1, ...rows.map((r) => r.left ?? 0));
  const sides = left ? 'grid-cols-2' : 'grid-cols-1';
  return (
    <div className="flex flex-col gap-2.5">
      <div className={`grid gap-1 text-[13px] text-muted ${sides}`}>
        {left && <span className="flex items-center justify-end gap-1.5">{left}<i aria-hidden className="size-3 rounded-[3px] bg-info" /></span>}
        <span className="flex items-center gap-1.5"><i aria-hidden className="size-3 rounded-[3px] bg-navy" />{right}</span>
      </div>
      <ul className="flex flex-col gap-2.5">
        {rows.map((r, i) => (
          <li key={r.key} className={`${i >= PHONE_ROWS ? 'max-sm:hidden' : ''} flex flex-col gap-1`}>
            <span className={`text-sm leading-tight ${left ? 'text-center' : ''} ${r.key === topKey ? 'font-bold' : ''}`}>{r.label}</span>
            <span className={`grid gap-1 ${sides}`}>
              {left && (
                <span className="flex items-center justify-end gap-2">
                  <Value value={r.left} few={few} />
                  <span aria-hidden className="block h-4 rounded-l-[4px] bg-info" style={{ width: `${((r.left ?? 0) / maxLeft) * 75}%` }} />
                </span>
              )}
              <span className="flex items-center gap-2">
                <span aria-hidden className="block h-4 min-w-0.5 rounded-r-[4px] bg-navy" style={{ width: `${(r.right / max) * 75}%` }} />
                <span className="text-sm font-semibold tabular-nums">{r.right}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
