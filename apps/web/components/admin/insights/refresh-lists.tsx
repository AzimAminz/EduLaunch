'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useTransition } from 'react';
import { refreshLists } from '@/lib/admin/insight-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';
import { toast } from '../toast';
import { Callout, IconText, buttonClass } from '../ui';

const EVERY = 3000;

/** Says how many students' recommendations are out of date, works them out again, and follows the progress. */
export function RefreshLists({ due, running, t }: { due: number; running: { done: number; total: number } | null; t: Dictionary['admin']['insights']['lists'] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const isRunning = !!running;
  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => router.refresh(), EVERY);
    return () => clearInterval(timer);
  }, [isRunning, router]);

  if (running)
    return (
      <Callout tone="info" role="status">
        {format(t.running, { done: running.done, total: running.total })}
      </Callout>
    );
  if (!due) return null;
  return (
    <Callout
      tone="warn"
      action={
        <button
          type="button"
          disabled={busy}
          className={buttonClass('secondary', 'sm')}
          onClick={() =>
            start(async () => {
              const { ok } = await refreshLists();
              toast(ok ? t.started : t.failed, ok ? 'ok' : 'bad');
              if (ok) router.refresh();
            })
          }
        >
          <IconText icon="rotate" busy={busy}>
            {t.refresh}
          </IconText>
        </button>
      }
    >
      {format(t.stale, { n: due })}
    </Callout>
  );
}
