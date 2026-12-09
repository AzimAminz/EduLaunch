'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { fixCatalogueData, type CatalogueDataState } from '@/lib/admin/actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon, type AdminIconName } from './icons';
import { buttonClass } from './ui';

type T = Dictionary['admin']['institutions']['data'];
type Action = 'read_special' | 'create_drafts' | 'add_special';

/** The bulk fixes for one institution's catalogue data, each with how many items it would act on. */
export function CatalogueDataActions({ locale, institutionId, counts, t, errors }: { locale: Locale; institutionId: string; counts: Record<Action, number>; t: T; errors: Dictionary['admin']['errors'] }) {
  const [state, onSubmit, pending] = useFormAction<CatalogueDataState>(fixCatalogueData, {});
  const router = useRouter();
  // The counts on the page come from the server: show the new ones once an action has run.
  useEffect(() => {
    if (state.doneAt) router.refresh();
  }, [state.doneAt, router]);
  const rows: Array<{ action: Action; icon: AdminIconName }> = [
    { action: 'read_special', icon: 'rotate' },
    { action: 'create_drafts', icon: 'plus' },
    { action: 'add_special', icon: 'pencil' },
  ];
  return (
    <div className="flex flex-col gap-3">
      {rows.map(({ action, icon }) => (
        <form key={action} onSubmit={onSubmit} className="flex flex-col gap-3 rounded-[8px] border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="institutionId" value={institutionId} />
          <input type="hidden" name="action" value={action} />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-semibold">{format(t.actions[action].title, { count: counts[action] })}</p>
            <p className="text-[13px] text-muted">{t.actions[action].body}</p>
          </div>
          <button type="submit" disabled={pending || counts[action] === 0} className={`${buttonClass(counts[action] ? 'primary' : 'secondary')} shrink-0 self-start sm:self-auto`}>
            <AdminIcon name={icon} size={16} />
            {pending ? t.working : t.actions[action].button}
          </button>
        </form>
      ))}
      {state.error && !pending && (
        <p role="alert" className="rounded-[8px] bg-red/10 px-3 py-2 text-sm text-[#b33a35]">
          {errors[state.error as keyof typeof errors] ?? errors.generic}
        </p>
      )}
      {state.done && !pending && (
        <p role="status" className="rounded-[8px] bg-mint px-3 py-2 text-sm">
          {format(t.done[state.done.action], { count: state.done.count, updated: state.done.updated ?? 0, failed: state.done.failed ?? 0 })}
        </p>
      )}
    </div>
  );
}
