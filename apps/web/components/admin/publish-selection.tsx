'use client';

import Link from 'next/link';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { publishMany, type AdminFormState } from '@/lib/admin/actions';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { Modal } from '@/components/ui/modal';
import { useFormAction } from '@/components/ui/use-form-action';
import { AdminIcon } from './icons';
import { toast } from './toast';
import { Callout, IconText, buttonClass } from './ui';

interface Selection {
  picked: ReadonlySet<string>;
  everything: boolean;
  page: string[];
  set: (ids: string[], on: boolean) => void;
}
const Context = createContext<Selection | null>(null);

const box = 'size-[18px] shrink-0 cursor-pointer accent-navy';

/** One programme's checkbox; an empty space keeps the names aligned when there is nothing to publish. */
export function PickRow({ id, label }: { id: string | null; label: string }) {
  const s = useContext(Context);
  if (!id || !s) return <span aria-hidden className="size-[18px] shrink-0" />;
  return (
    // Above the row's own link, with room around it for a finger.
    <label className="relative z-10 -m-3 flex p-3">
      <input type="checkbox" aria-label={label} checked={s.everything || s.picked.has(id)} onChange={(e) => s.set([id], e.target.checked)} className={box} />
    </label>
  );
}

/** The checkbox in the heading: every programme on this page that is ready. */
export function PickPage({ label }: { label: string }) {
  const s = useContext(Context);
  if (!s || s.page.length === 0) return <span aria-hidden className="size-[18px] shrink-0" />;
  const on = s.page.filter((id) => s.everything || s.picked.has(id)).length;
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={on === s.page.length}
      ref={(el) => {
        if (el) el.indeterminate = on > 0 && on < s.page.length;
      }}
      onChange={() => s.set(s.page, on < s.page.length)}
      className={box}
    />
  );
}

/**
 * Publishing many programmes from a list. The rows (PickRow) tick programmes, across pages; "select all" takes every
 * unpublished one under the list's filters. The server checks each again: incomplete ones stay drafts and are listed
 * with the reason.
 */
export function PublishSelection({ locale, filters, page, total, t, errors, children }: {
  locale: Locale;
  /** The list's filters, which "all" means everything under. */
  filters: { institutionId?: string; status?: string; q?: string; level?: string; campus?: string; state?: string; faculty?: string; requirements?: string };
  /** Programmes on this page that are ready to publish. */
  page: string[];
  /** Unpublished programmes under the filters, on every page. */
  total: number;
  t: Dictionary['admin']['programmes']['publish'];
  errors: Dictionary['admin']['errors'];
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [everything, setEverything] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [state, onSubmit, pending] = useFormAction<AdminFormState>(async (previous, form) => {
    const next = await publishMany(previous, form);
    setConfirming(false);
    if (next.published) {
      setPicked(new Set());
      setEverything(false);
      if (next.published.done) toast(format(t.done, { n: next.published.done, requirements: next.published.requirements }));
    }
    return next;
  }, {});

  const set = (ids: string[], on: boolean) => {
    // Unticking one while "all" is on keeps what this page shows.
    const base = new Set(everything ? page : picked);
    for (const id of ids) if (on) base.add(id); else base.delete(id);
    setEverything(false);
    setPicked(base);
  };
  const count = everything ? total : picked.size;
  const pageFull = page.length > 0 && page.every((id) => picked.has(id));
  const result = pending ? undefined : state.published;

  return (
    <Context.Provider value={{ picked, everything, page, set }}>
      <form id="publish-many" onSubmit={onSubmit} hidden>
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="institutionId" value={filters.institutionId ?? ''} />
        <input type="hidden" name="status" value={filters.status ?? ''} />
        <input type="hidden" name="q" value={filters.q ?? ''} />
        <input type="hidden" name="level" value={filters.level ?? ''} />
        <input type="hidden" name="campus" value={filters.campus ?? ''} />
        <input type="hidden" name="state" value={filters.state ?? ''} />
        <input type="hidden" name="faculty" value={filters.faculty ?? ''} />
        <input type="hidden" name="requirements" value={filters.requirements ?? ''} />
        {everything && <input type="hidden" name="all" value="1" />}
        {!everything && [...picked].map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
      </form>
      {/* Nothing ticked: one quiet line. Ticking a programme brings up the bar (like a mail inbox). */}
      {total > 0 && count === 0 && (
        <p aria-live="polite" className="px-1 text-[13px] leading-relaxed text-muted">
          <AdminIcon name="info" size={14} className="mr-1.5 inline-block align-[-2px]" />
          {format(t.hint, { n: total })}{' '}
          <button type="button" onClick={() => setEverything(true)} className="rounded-sm font-semibold text-info-ink underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50">
            {format(t.selectAllLower, { n: total })}
          </button>
        </p>
      )}
      {count > 0 && (
        <div className="sticky top-[64px] z-20 flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 rounded-[12px] bg-navy px-4 py-1.5 text-sm text-white shadow-[0_8px_24px_rgba(20,39,71,0.22)] lg:top-3">
          <p aria-live="polite" className="font-semibold">
            {format(t.selected, { n: count })}
          </p>
          <button type="button" onClick={() => { setPicked(new Set()); setEverything(false); }} className="rounded-sm py-1.5 font-medium text-white/75 underline-offset-2 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
            {t.clear}
          </button>
          <span className="ml-auto flex flex-wrap items-center gap-2">
            {!everything && pageFull && total > picked.size && (
              <button type="button" onClick={() => setEverything(true)} className="inline-flex h-9 items-center rounded-[10px] border border-white/30 px-3.5 font-semibold hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
                {format(t.selectAll, { n: total })}
              </button>
            )}
            <button type="button" disabled={pending} onClick={() => setConfirming(true)} className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-yellow px-4 font-bold text-navy hover:bg-yellow/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60">
              <IconText icon="check" busy={pending}>
                {format(t.publish, { n: count })}
              </IconText>
            </button>
          </span>
        </div>
      )}
      {result && (result.held.length > 0 || result.failed.length > 0 || result.requirementsLeft > 0) && (
        <Callout tone="warn" role="status">
          <p className="font-semibold">{format(t.result, { done: result.done, left: result.held.length + result.failed.length })}</p>
          {result.held.length + result.failed.length > 0 && (
            <ul className="mt-1 flex max-h-60 flex-col gap-0.5 overflow-y-auto text-[13px]">
              {[...result.held.map((h) => ({ ...h, why: h.reasons.map((r) => t.reasons[r]).join(' · ') })), ...result.failed.map((f) => ({ ...f, why: errors[f.error] }))].map((x) => (
                <li key={x.id}>
                  <Link href={`/${locale}/admin/program/${x.id}`} className="font-semibold underline-offset-2 hover:underline">
                    {x.name}
                  </Link>
                  : {x.why}
                </li>
              ))}
            </ul>
          )}
          {result.requirementsLeft > 0 && <p className="mt-1 text-[13px]">{format(t.requirementsLeft, { n: result.requirementsLeft })}</p>}
        </Callout>
      )}
      {!pending && state.error && (
        <Callout tone="bad" role="alert">
          {errors[state.error]}
        </Callout>
      )}
      {children}
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        alert
        busy={pending}
        icon={<AdminIcon name="checkCircle" size={20} />}
        title={format(t.confirmTitle, { n: count })}
        description={pending ? t.working : t.confirmBody}
        footer={
          <>
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={buttonClass('secondary')}>
              {t.cancel}
            </button>
            {/* The dialog sits outside the form (a portal), so the button names the form it sends. */}
            <button type="submit" form="publish-many" disabled={pending} data-autofocus className={buttonClass('primary')}>
              <IconText icon="check" busy={pending}>
                {t.yes}
              </IconText>
            </button>
          </>
        }
      />
    </Context.Provider>
  );
}
