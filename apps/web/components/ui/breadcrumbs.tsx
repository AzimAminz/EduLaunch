'use client';

import Link from 'next/link';

export interface BreadcrumbItem {
  label: string;
  href: string;
}

/**
 * Shared breadcrumb bar used by both the student portal and the admin console.
 * Renders clickable ancestor items, chevron separators on sm+, a compact back-arrow
 * link to the immediate parent on small phones, and clearly marks the current page.
 */
export function BreadcrumbNav({ items, current }: { items: BreadcrumbItem[]; current?: string }) {
  // Deduplicate by href/label and avoid repeating the current page in the trail.
  const seen = new Set<string>();
  const clean = items.filter((item) => {
    const key = `${item.href}::${item.label}`;
    if (!item.label || item.label === current || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (clean.length === 0 && !current) return null;

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
        {clean.map((c, i) => (
          <li key={`${c.href}-${i}`} className={`min-w-0 items-center gap-1.5 ${i === clean.length - 1 ? 'flex' : 'hidden sm:flex'}`}>
            <Link
              href={c.href}
              className="inline-flex min-w-0 items-center gap-1 rounded-sm transition-colors hover:text-navy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
            >
              {i === clean.length - 1 && (
                <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 sm:hidden">
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              )}
              <span className="truncate">{c.label}</span>
            </Link>
            {(current || i < clean.length - 1) && (
              <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="hidden shrink-0 text-muted/70 sm:block">
                <path d="M9 18l6-6-6-6" />
              </svg>
            )}
          </li>
        ))}
        {current && (
          <li aria-current="page" className="hidden min-w-0 font-semibold text-navy sm:block">
            {current}
          </li>
        )}
      </ol>
    </nav>
  );
}
