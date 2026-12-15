'use client';

import { useTransition } from 'react';
import { dismissEpanduanUpdates } from '@/lib/admin/actions';
import { AdminIcon } from './icons';
import { toast } from './toast';
import { iconButtonClass } from './ui';

/** "Hide": these ePanduan updates have been seen; only later ones show on the home page. */
export function DismissUpdates({ locale, institutionId, label, done, error }: { locale: string; institutionId: string; label: string; done: string; error: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={label}
      title={label}
      onClick={() =>
        start(async () => {
          const { ok } = await dismissEpanduanUpdates(locale, institutionId);
          toast(ok ? done : error, ok ? 'ok' : 'bad');
        })
      }
      className={iconButtonClass}
    >
      <AdminIcon name={pending ? 'spinner' : 'x'} size={16} />
    </button>
  );
}
