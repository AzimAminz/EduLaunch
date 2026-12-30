'use client';

import Link from 'next/link';
import { useState } from 'react';
import { leader } from '@/lib/admin/insight-findings';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { focusRing } from '../ui';

/** Column and row of each state, roughly where it lies: the Peninsula on the left, Sabah and Sarawak on the right. */
const PLACES: Record<string, { code: string; at: [number, number] }> = {
  Perlis: { code: 'PLS', at: [1, 1] },
  Kedah: { code: 'KDH', at: [2, 1] },
  Kelantan: { code: 'KTN', at: [3, 1] },
  Terengganu: { code: 'TRG', at: [4, 1] },
  'Pulau Pinang': { code: 'PNG', at: [1, 2] },
  Perak: { code: 'PRK', at: [2, 2] },
  Pahang: { code: 'PHG', at: [3, 2] },
  Selangor: { code: 'SGR', at: [1, 3] },
  'WP Kuala Lumpur': { code: 'KUL', at: [2, 3] },
  'WP Putrajaya': { code: 'PJY', at: [3, 3] },
  'Negeri Sembilan': { code: 'NSN', at: [2, 4] },
  Melaka: { code: 'MLK', at: [3, 4] },
  Johor: { code: 'JHR', at: [4, 4] },
  Sarawak: { code: 'SWK', at: [6, 3] },
  'WP Labuan': { code: 'LBN', at: [6, 2] },
  Sabah: { code: 'SBH', at: [7, 2] },
};
const STEPS = ['bg-info-soft', 'bg-[#8fb0f0]', 'bg-info text-white', 'bg-info-ink text-white'];
const stepOf = (percent: number) => STEPS[Math.min(3, Math.max(0, Math.floor(percent / 10) - 1))]!;

interface Props {
  states: Array<{ state: string; fields: Array<{ id: string; percent: number | null }>; href: string }>;
  fields: Array<{ id: string; label: string }>;
  /** The field shown first: the most liked. */
  initial: string;
  t: Dictionary['admin']['insights']['states'];
}

/** Malaysia as tiles of equal size, so small states read as easily as large ones; darker means more students like the field. */
export function StateMap({ states, fields, initial, t }: Props) {
  const [field, setField] = useState(initial);
  const name = fields.find((f) => f.id === field)?.label ?? '';
  const of = new Map(states.map((s) => [s.state, { percent: s.fields.find((f) => f.id === field)?.percent ?? null, href: s.href }]));
  const top = leader([...of], ([, s]) => s.percent);
  return (
    <>
      <p aria-live="polite" className="text-[19px] font-bold leading-snug">
        {top ? format(t.top, { field: name, state: top[0], percent: top[1].percent! }) : format(t.tie, { field: name })}
      </p>
      <label className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
        {t.field}
        <select value={field} onChange={(e) => setField(e.target.value)} className="h-10 min-w-0 max-w-full rounded-[10px] border border-line bg-white px-3 text-sm font-semibold text-navy outline-none focus-visible:border-navy focus-visible:ring-2 focus-visible:ring-navy/15">
          {fields.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <ul className="grid max-w-[520px] grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,.35fr)_repeat(2,minmax(0,1fr))] gap-1">
        {Object.entries(PLACES).map(([state, { code, at }]) => {
          const s = of.get(state);
          const percent = s?.percent ?? null;
          const look = 'flex aspect-square flex-col items-center justify-center rounded-[8px] leading-tight';
          return (
            <li key={state} style={{ gridColumn: at[0], gridRow: at[1] }}>
              {s && percent !== null ? (
                <Link href={s.href} title={format(t.cell, { state, percent, field: name })} aria-label={format(t.cell, { state, percent, field: name })} className={`${look} ${stepOf(percent)} ${focusRing} hover:brightness-95`}>
                  <span className="text-[12px]">{code}</span>
                  <span className="text-[15px] font-bold tabular-nums sm:text-[17px]">{percent}%</span>
                </Link>
              ) : (
                <span role="img" title={format(t.empty, { state })} aria-label={format(t.empty, { state })} className={`${look} border border-dashed border-[#cfd6e2] text-[12px] text-muted`}>
                  {code}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        <span>{t.scale}</span>
        {['0–19%', '20–29%', '30–39%', '40%+'].map((range, i) => (
          <span key={range} className="flex items-center gap-1.5">
            <i aria-hidden className={`size-3 rounded-[3px] ${STEPS[i]}`} />
            {range}
          </span>
        ))}
      </div>
    </>
  );
}
