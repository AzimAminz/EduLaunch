'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { AdminIcon } from './icons';

/**
 * One filter of a list (institution, order) as a plain select: choosing an option opens that address. Each option
 * carries its own address, already built by the page, so the list's other filters and sort are kept.
 */
export function FilterSelect({ label, value, options, small = false }: { label: string; value: string; options: Array<{ value: string; label: string; href: string }>; small?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className="relative flex min-w-0 items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        aria-busy={pending || undefined}
        onChange={(e) => {
          const next = options.find((o) => o.value === e.target.value);
          if (next) start(() => router.push(next.href));
        }}
        className={`min-w-0 max-w-[280px] appearance-none truncate rounded-[10px] border border-line bg-white py-0 pl-3.5 pr-9 text-navy outline-none transition-colors hover:border-navy/30 focus-visible:border-navy focus-visible:ring-2 focus-visible:ring-navy/15 ${small ? 'h-9 text-[13px]' : 'h-11 text-sm lg:h-10'} ${value && !small ? 'font-semibold' : ''}`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <AdminIcon name={pending ? 'spinner' : 'chevronDown'} size={14} className="pointer-events-none absolute right-3 text-muted" />
    </label>
  );
}
