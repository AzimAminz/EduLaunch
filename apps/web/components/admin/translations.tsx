'use client';

import { useState, useTransition } from 'react';
import { buttonClass } from '@/components/admin/ui';
import type { TranslationDecision, TranslationRow as Row } from '@/lib/admin/api';
import { decide, propose } from '@/lib/admin/translation-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';

type T = Dictionary['admin']['translations'];

const BADGE = { pending: 'bg-cream text-[#7a4f06]', missing: 'bg-bg text-muted', approved: 'bg-mint text-[#145c3b]', rejected: 'bg-red/10 text-[#9c302b]' };

/** Asks the local model for the next few texts; only shown when some are not translated. */
export function ProposeTranslations({ locale, t }: { locale: string; t: T }) {
  const [busy, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy}
        className={buttonClass('primary')}
        onClick={() =>
          start(async () => {
            const r = await propose(locale);
            setMessage(r.ok ? { ok: true, text: format(t.proposed, { proposed: r.proposed, read: r.read, left: r.left }) } : { ok: false, text: t.errors[r.error] });
          })
        }
      >
        {busy ? t.proposing : t.propose}
      </button>
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-sm font-semibold ${message.ok ? 'text-[#145c3b]' : 'text-[#9c302b]'}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}

/** One official BM text with its English and what the admin can do about it. */
export function TranslationItem({ locale, row, t }: { locale: string; row: Row; t: T }) {
  const [busy, start] = useTransition();
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const run = (decision: TranslationDecision) =>
    start(async () => {
      const r = await decide(locale, row.id, decision);
      setFailed(!r.ok);
      if (r.ok) setDraft(null);
    });
  const button = (label: string, onClick: () => void, primary = false) => (
    <button type="button" disabled={busy} onClick={onClick} className={buttonClass(primary ? 'primary' : 'secondary', 'sm')}>
      {label}
    </button>
  );

  return (
    <li className="flex flex-col gap-2 border-t border-line px-4 py-3 first:border-t-0">
      <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-semibold">
        <span className={`rounded-full px-2 py-0.5 ${BADGE[row.status]}`}>{t.tabs[row.status]}</span>
        <span className="rounded-full bg-bg px-2 py-0.5 text-muted">{t.kind[row.kind]}</span>
        {row.method && <span className="rounded-full bg-blue px-2 py-0.5">{t.method[row.method]}</span>}
      </div>
      <p lang="ms" className="break-words text-[13px] text-muted">
        {row.source}
      </p>
      {draft === null ? (
        <p lang="en" className={`break-words text-sm ${row.english ? 'font-medium' : 'text-muted'}`}>
          {row.english ?? t.none}
        </p>
      ) : (
        <textarea aria-label={t.english} lang="en" rows={3} maxLength={3000} value={draft} onChange={(e) => setDraft(e.target.value)} className="w-full rounded-[8px] border border-line bg-white px-3 py-2 text-sm" />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {draft !== null ? (
          <>
            {button(t.save, () => run({ action: 'edit', english: draft }), true)}
            {button(t.cancel, () => setDraft(null))}
          </>
        ) : (
          <>
            {row.status !== 'approved' && row.english && button(t.approve, () => run({ action: 'approve' }), true)}
            {button(t.edit, () => setDraft(row.english ?? ''))}
            {(row.status === 'pending' || row.status === 'approved') && button(t.reject, () => run({ action: 'reject' }))}
            {row.status !== 'missing' && row.method !== 'rules' && row.status !== 'pending' && button(t.reset, () => run({ action: 'reset' }))}
          </>
        )}
        {failed && (
          <p role="alert" className="text-[13px] font-semibold text-[#9c302b]">
            {t.errors.generic}
          </p>
        )}
      </div>
    </li>
  );
}
