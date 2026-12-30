'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { Modal } from '@/components/ui/modal';
import type { Dictionary } from '@/lib/i18n/locale';
import { chooseField, clearGoal } from '@/lib/roadmap/actions';
import type { Tone } from '@/lib/roadmap/view';
import { Chevron, Status } from './status';

type PickWords = Dictionary['roadmap']['picks'];

export interface FieldOption {
  key: string;
  name: string;
  /** Names in both languages and everyday words, in lower case, to search in. */
  search: string;
  group: string;
  /** The map of this field without keeping it as the student's own. */
  href: string;
  tone: Tone;
  status: string;
}

/** Every field of study in one searchable list, the suggested ones first; choosing one draws the path to it. */
export function FieldList({ t, fields, suggested, selected, busy, onPick }: { t: PickWords; fields: FieldOption[]; suggested: string[]; selected: string | null; busy: boolean; onPick: (field: FieldOption) => void }) {
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = fields.filter((f) => words.every((w) => f.search.includes(w)));
  // While searching, one plain list by group; before that, the suggested fields are not repeated under their group.
  const first = words.length ? [] : suggested.flatMap((key) => found.find((f) => f.key === key) ?? []);
  const rest = found.filter((f) => !first.includes(f));
  const sections = [{ title: t.title, list: first }, ...[...new Set(rest.map((f) => f.group))].map((g) => ({ title: g, list: rest.filter((f) => f.group === g) }))].filter((s) => s.list.length);
  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t.search}
        placeholder={t.search}
        className="h-12 w-full shrink-0 rounded-[12px] border border-line px-4 text-base focus-visible:border-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/30"
      />
      {!found.length && <p role="status" className="text-sm text-muted">{t.empty}</p>}
      {sections.map(({ title, list }) => (
        <section key={title} className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-muted">{title}</h3>
          <ul className="flex flex-col divide-y divide-line">
            {list.map((f) => (
              <li key={f.key}>
                <button
                  type="button"
                  disabled={busy}
                  aria-current={f.key === selected ? 'true' : undefined}
                  onClick={() => onPick(f)}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-[10px] px-2 py-2 text-left hover:bg-navy/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60 disabled:opacity-60 ${f.key === selected ? 'bg-cream' : ''}`}
                >
                  <span className="min-w-0 text-[15px] font-medium">{f.name}</span>
                  <Status tone={f.tone}>{f.status}</Status>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/**
 * Choosing a field: it is kept as the student's own and the map opens on it. While looking at another qualification's
 * path nothing is kept, the map only changes.
 */
export function useFieldChoice(home: string, keep: boolean) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const run = (action: () => Promise<{ ok: boolean }>, done?: () => void) =>
    start(async () => {
      setFailed(false);
      if (!(await action()).ok) return setFailed(true);
      done?.();
      router.push(home, { scroll: false });
    });
  return {
    busy,
    failed,
    pick: (f: FieldOption, done?: () => void) => {
      if (keep) return run(() => chooseField(f.key), done);
      done?.();
      router.push(f.href, { scroll: false });
    },
    reset: () => run(clearGoal),
  };
}
export type FieldChoice = ReturnType<typeof useFieldChoice>;

/** The same list behind a button. */
export function FieldPicker({ t, label, close, fields, suggested, selected, choice, className }: { t: PickWords; label: string; close: string; fields: FieldOption[]; suggested: string[]; selected: string | null; choice: FieldChoice; className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>{label}</button>
      <Modal open={open} onClose={() => setOpen(false)} side closeLabel={close} title={t.browseTitle}>
        {choice.failed && <p role="alert" className="text-sm text-bad-ink">{t.failed}</p>}
        <FieldList t={t} fields={fields} suggested={suggested} selected={selected} busy={choice.busy} onPick={(f) => (f.key === selected ? setOpen(false) : choice.pick(f, () => setOpen(false)))} />
      </Modal>
    </>
  );
}

/** Before there is a map: which field the student wants. A few suggestions as large buttons, every other one behind one more. */
export function AskField({ t, close, fields, suggested, home, keep }: { t: PickWords; close: string; fields: FieldOption[]; suggested: string[]; home: string; keep: boolean }) {
  const choice = useFieldChoice(home, keep);
  const first = suggested.flatMap((key) => fields.find((f) => f.key === key) ?? []);
  return (
    <section aria-labelledby="pilih-bidang" className="flex flex-col items-center gap-5 rounded-[22px] bg-white px-5 py-8 text-center sm:py-12">
      <Image src="/illustrations/rimau-waving.png" alt="" width={112} height={112} />
      <h2 id="pilih-bidang" className="text-balance text-2xl font-semibold leading-tight">{t.question}</h2>
      {choice.failed && <p role="alert" className="text-sm text-bad-ink">{t.failed}</p>}
      {first.length > 0 && (
        <div className="flex w-full max-w-md flex-col gap-2">
          <p className="text-sm text-muted">{t.title}</p>
          <ul className="flex flex-col gap-2">
            {first.map((f) => (
              <li key={f.key}>
                <button type="button" disabled={choice.busy} onClick={() => choice.pick(f)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-[16px] border-2 border-line px-4 py-2 text-left text-[15px] font-semibold transition-colors hover:border-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60 disabled:opacity-60">
                  {f.name}
                  <Chevron />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <FieldPicker
        t={t}
        label={first.length ? t.browse : t.browseAll}
        close={close}
        fields={fields}
        suggested={suggested}
        selected={null}
        choice={choice}
        className={`inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60 ${first.length ? 'underline underline-offset-4' : 'bg-navy text-white'}`}
      />
    </section>
  );
}
