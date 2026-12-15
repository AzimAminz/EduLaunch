'use client';

import { useParams, useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { AdminIcon } from './icons';

/** "Try again" under a page that could not load its data: asks the server once more without leaving the page. */
export function RetryButton() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const { lang } = useParams<{ lang: string }>();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => start(() => router.refresh())}
      className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-line bg-white px-4 text-sm font-semibold hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 disabled:opacity-50"
    >
      <AdminIcon name={busy ? 'spinner' : 'rotate'} size={16} />
      {lang === 'en' ? 'Try again' : 'Cuba lagi'}
    </button>
  );
}
