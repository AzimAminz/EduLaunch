'use client';

import { useRef, useState, type ReactNode } from 'react';
import { bulkReview, type AdminFormState } from '@/lib/admin/actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon } from './icons';
import { Toast } from './toast';
import { Callout, IconText, buttonClass } from './ui';

type Texts = Dictionary['admin']['tasks']['bulk'];

/**
 * Wraps the review list (its rows carry the checkboxes) with "select all" and, once something is ticked, one action for
 * the ticked rows: send for review or approve. It asks first, then lists anything that could not go through and why.
 */
export function BulkTasks({ locale, action, total, t, errors, children }: {
  locale: Locale;
  action: 'submit' | 'approve';
  /** How many rows on this page can be chosen. */
  total: number;
  t: Texts;
  errors: Dictionary['admin']['errors'];
  children: ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const formId = `bulk-${action}`;
  const [count, setCount] = useState(0);
  const [confirming, setConfirming] = useState(false);
  // The ticked rows become their tasks (a programme alone takes its requirements along).
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(async (previous, data) => {
    for (const key of data.getAll('groups')) {
      formRef.current?.querySelectorAll<HTMLElement>(`[data-group="${CSS.escape(String(key))}"]`).forEach((el) => {
        const [, id] = el.dataset.item!.split('|');
        data.append('items', el.dataset.item!);
        data.set(`name-${id}`, el.dataset.name!);
        data.set(`status-${id}`, el.dataset.status!);
      });
    }
    data.delete('groups');
    return bulkReview(previous, data);
  }, {});
  const boxes = () => [...(formRef.current?.querySelectorAll<HTMLInputElement>('input[name="groups"]') ?? [])];
  const recount = () => setCount(boxes().filter((b) => b.checked).length);
  // After a bulk action the list reloads; the confirm box closes and nothing stays ticked.
  const [seen, setSeen] = useState(state.savedAt);
  if (state.savedAt !== seen) {
    setSeen(state.savedAt);
    setConfirming(false);
    setCount(0);
  }
  const all = count > 0 && count === total;
  const approve = action === 'approve';
  const icon = approve ? 'check' : 'send';
  const bulk = !pending ? state.bulk : undefined;

  return (
    <form id={formId} ref={formRef} onSubmit={onSubmit} onChange={recount} className="flex flex-col gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="bulkAction" value={action} />
      {total > 0 && (
        <div className={`sticky top-[64px] z-20 flex min-h-12 items-center gap-3 rounded-[12px] px-4 py-1.5 transition-colors duration-150 lg:top-3 ${count ? 'bg-navy text-white shadow-[0_8px_24px_rgba(20,39,71,0.22)]' : ''}`}>
          <label className="flex cursor-pointer items-center gap-2.5 py-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={all}
              ref={(el) => {
                if (el) el.indeterminate = count > 0 && !all;
              }}
              onChange={() => {
                boxes().forEach((b) => (b.checked = !all));
                recount();
              }}
              className={`size-[18px] ${count ? 'accent-yellow' : 'accent-navy'}`}
            />
            {count ? format(t.selected, { count, total }) : t.selectAll}
          </label>
          <span className="flex-1" />
          {count > 0 && (
            <button type="button" disabled={pending} onClick={() => setConfirming(true)} className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-yellow px-4 text-sm font-bold text-navy hover:bg-yellow/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60">
              <IconText icon={icon}>{format(approve ? t.approve : t.submit, { count })}</IconText>
            </button>
          )}
        </div>
      )}
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        alert
        busy={pending}
        tone={approve ? 'neutral' : 'warn'}
        icon={<AdminIcon name={icon} size={20} />}
        title={format(approve ? t.approveTitle : t.submitTitle, { count })}
        description={pending ? t.working : approve ? t.approveBody : t.submitBody}
        footer={
          <>
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={buttonClass('secondary')} data-autofocus>
              {t.cancel}
            </button>
            {/* The dialog sits outside the form (a portal), so the button names the form it sends. */}
            <button type="submit" form={formId} disabled={pending} className={buttonClass('primary')}>
              <IconText icon={icon} busy={pending}>
                {t.yes}
              </IconText>
            </button>
          </>
        }
      />
      {bulk && bulk.done > 0 && <Toast showKey={state.savedAt}>{format(approve ? t.approved : t.sent, { count: bulk.done })}</Toast>}
      {bulk && (bulk.failed.length > 0 || bulk.requirementsFailed > 0) && (
        <Callout tone="warn" role="alert">
          {bulk.failed.length > 0 && (
            <details open>
              <summary className="cursor-pointer font-semibold">{format(t.failed, { count: bulk.failed.length })}</summary>
              <ul className="mt-1 max-h-60 list-disc overflow-y-auto pl-5 text-[13px]">
                {bulk.failed.map((f, i) => (
                  <li key={i}>
                    {f.name}: {errors[f.error]}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {bulk.requirementsFailed > 0 && <p>{format(t.requirementsFailed, { count: bulk.requirementsFailed })}</p>}
        </Callout>
      )}
      {!pending && state.error && (
        <Callout tone="bad" role="alert">
          {errors[state.error]}
        </Callout>
      )}
      {/* A fresh list after each bulk action, so nothing stays ticked. */}
      <div key={state.savedAt ?? 0}>{children}</div>
    </form>
  );
}
