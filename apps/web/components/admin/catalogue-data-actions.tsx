'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { fixCatalogueData, type CatalogueDataState } from '@/lib/admin/actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon, type AdminIconName } from './icons';
import { Toast } from './toast';
import { Callout, IconText, buttonClass } from './ui';

type T = Dictionary['admin']['institutions']['data'];
type Action = 'read_special' | 'create_drafts' | 'add_special';
const ROWS: Array<{ action: Action; icon: AdminIconName }> = [
  { action: 'read_special', icon: 'rotate' },
  { action: 'create_drafts', icon: 'plus' },
  { action: 'add_special', icon: 'pencil' },
];

/** The bulk fixes for one institution's catalogue data, each with how many items it would act on. `compact` shows only
 * the fixes that have something to do, on a light panel. */
export function CatalogueDataActions({ locale, institutionId, counts, t, errors, compact = false }: { locale: Locale; institutionId: string; counts: Record<Action, number>; t: T; errors: Dictionary['admin']['errors']; compact?: boolean }) {
  const [state, onSubmit, pending] = useFormAction<CatalogueDataState>(fixCatalogueData, {});
  const [running, setRunning] = useState<Action | null>(null);
  const router = useRouter();
  // The counts on the page come from the server: show the new ones once an action has run.
  useEffect(() => {
    if (state.doneAt) router.refresh();
  }, [state.doneAt, router]);
  const rows = compact ? ROWS.filter((r) => counts[r.action] > 0) : ROWS;
  if (rows.length === 0) return null;
  return (
    <div className={`flex flex-col ${compact ? 'rounded-[12px] bg-bg px-3 py-2.5' : ''}`}>
      {rows.map(({ action, icon }) => {
        const n = counts[action];
        return (
          <form
            key={action}
            onSubmit={(e) => {
              setRunning(action);
              onSubmit(e);
            }}
            className="flex items-center gap-3 border-t border-[#edf0f5] py-3 first:border-t-0 first:pt-0 last:pb-0"
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="institutionId" value={institutionId} />
            <input type="hidden" name="action" value={action} />
            <span className={`w-10 shrink-0 text-right text-[22px] font-bold leading-none tabular-nums ${n ? '' : 'text-muted/60'}`}>{n}</span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-semibold ${n ? '' : 'text-muted'}`}>{t.actions[action].title}</p>
              <p className="text-[13px] text-muted">{t.actions[action].body}</p>
            </div>
            {n > 0 ? (
              <button type="submit" disabled={pending} className={buttonClass('secondary', 'sm')}>
                <IconText icon={icon} busy={pending && running === action}>
                  {t.actions[action].button}
                </IconText>
              </button>
            ) : (
              <AdminIcon name="check" size={18} className="text-ok" />
            )}
          </form>
        );
      })}
      {state.error && !pending && (
        <Callout tone="bad" role="alert">
          {errors[state.error as keyof typeof errors] ?? errors.generic}
        </Callout>
      )}
      {state.done && !pending && <Toast showKey={state.doneAt}>{format(t.done[state.done.action], { count: state.done.count, updated: state.done.updated ?? 0, failed: state.done.failed ?? 0 })}</Toast>}
    </div>
  );
}
