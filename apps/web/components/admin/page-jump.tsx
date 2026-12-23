'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/** "Go to page": a number box for a long list, opening the page through an address the server built. */
export function PageJump({ template, marker, page, pages, label, go }: { template: string; marker: string; page: number; pages: number; label: string; go: string }) {
  const router = useRouter();
  const [value, setValue] = useState(String(page));
  const [pending, start] = useTransition();
  const open = () => {
    const n = Math.min(pages, Math.max(1, Math.round(Number(value)) || 1));
    setValue(String(n));
    if (n !== page) start(() => router.push(template.replace(marker, String(n))));
  };
  return (
    <form
      noValidate
      className="flex items-center gap-1.5 text-[13px]"
      onSubmit={(e) => {
        e.preventDefault();
        open();
      }}
    >
      <label className="flex items-center gap-1.5 whitespace-nowrap text-muted">
        {label}
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={pages}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-9 w-16 rounded-[10px] border border-line bg-white px-2 text-center tabular-nums text-navy outline-none focus-visible:border-navy focus-visible:ring-2 focus-visible:ring-navy/15"
        />
      </label>
      <button type="submit" aria-busy={pending || undefined} className={`h-9 rounded-[10px] px-3 font-semibold text-navy hover:bg-navy/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50`}>
        {go}
      </button>
    </form>
  );
}
