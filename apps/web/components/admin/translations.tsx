'use client';

import { useState, useTransition } from 'react';
import { Chip, IconText, buttonClass, fieldClass, type Tone } from '@/components/admin/ui';
import type { TranslationDecision, TranslationRow as Row } from '@/lib/admin/api';
import { decide, propose } from '@/lib/admin/translation-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';

type T = Dictionary['admin']['translations'];

const TONE: Record<Row['status'], Tone> = { pending: 'warn', missing: 'idle', approved: 'ok', rejected: 'bad' };

/** Asks the local model for the next few texts; only shown when some are not translated. */
export function ProposeTranslations({ locale, t }: { locale: string; t: T }) {
  const [busy, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy}
        className={buttonClass('secondary', 'sm')}
        onClick={() =>
          start(async () => {
            const r = await propose(locale);
            setMessage(r.ok ? { ok: true, text: format(t.proposed, { proposed: r.proposed, read: r.read, left: r.left }) } : { ok: false, text: t.errors[r.error] });
          })
        }
      >
        <IconText icon="sparkle" busy={busy}>
          {busy ? t.proposing : t.propose}
        </IconText>
      </button>
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-[13px] font-semibold ${message.ok ? 'text-ok-ink' : 'text-bad-ink'}`}>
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
  const button = (key: string, label: string, onClick: () => void, primary = false) => (
    <button key={key} type="button" disabled={busy} onClick={onClick} className={buttonClass(primary ? 'primary' : 'secondary', 'sm')}>
      {label}
    </button>
  );
  const language = 'mb-1 block text-[11px] font-bold text-muted';

  return (
    <li className="flex flex-col gap-2.5 border-t border-[#edf0f5] px-4 py-3.5 first:border-t-0">
      <div className="grid gap-2.5 md:grid-cols-2 md:gap-5">
        <div className="min-w-0">
          <span className={language}>BM</span>
          <p lang="ms" className="break-words text-sm">
            {row.source}
          </p>
        </div>
        <div className="min-w-0">
          <span className={language}>EN</span>
          {draft === null ? (
            <p lang="en" className={`break-words text-sm ${row.english ? 'font-semibold' : 'text-muted'}`}>
              {row.english ?? t.none}
            </p>
          ) : (
            <textarea autoFocus aria-label={t.english} lang="en" rows={3} maxLength={3000} value={draft} onChange={(e) => setDraft(e.target.value)} className={fieldClass} />
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={TONE[row.status]}>{t.tabs[row.status]}</Chip>
        <span className="text-[12px] text-muted">
          {t.kind[row.kind]}
          {row.method && ` · ${t.method[row.method]}`}
        </span>
        <span className="ml-auto flex items-center gap-2">
          {failed && (
            <span role="alert" className="text-[13px] font-semibold text-bad-ink">
              {t.errors.generic}
            </span>
          )}
          {draft !== null ? (
            <>
              {button('cancel', t.cancel, () => setDraft(null))}
              {button('save', t.save, () => run({ action: 'edit', english: draft }), true)}
            </>
          ) : (
            <>
              {(row.status === 'pending' || row.status === 'approved') && button('reject', t.reject, () => run({ action: 'reject' }))}
              {row.status !== 'missing' && row.method !== 'rules' && row.status !== 'pending' && button('reset', t.reset, () => run({ action: 'reset' }))}
              {button('edit', t.edit, () => setDraft(row.english ?? ''))}
              {row.status !== 'approved' && row.english && button('approve', t.approve, () => run({ action: 'approve' }), true)}
            </>
          )}
        </span>
      </div>
    </li>
  );
}
