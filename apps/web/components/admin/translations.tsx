'use client';

import { useState, useTransition } from 'react';
import { Chip, buttonClass, fieldClass, type Tone } from '@/components/admin/ui';
import type { TranslationDecision, TranslationRow as Row } from '@/lib/admin/api';
import { decide } from '@/lib/admin/translation-actions';
import type { Dictionary } from '@/lib/i18n/locale';

type T = Dictionary['admin']['translations'];

const TONE: Record<Row['status'], Tone> = { pending: 'idle', missing: 'idle', approved: 'ok', rejected: 'bad' };

/** One official text with its automatic translation, which an admin may correct or take back. */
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
  const to = row.sourceLanguage === 'ms' ? 'en' : 'ms';
  const code = { ms: 'BM', en: 'EN' } as const;
  const language = 'mb-1 block text-[11px] font-bold text-muted';

  return (
    <li className="flex flex-col gap-2.5 border-t border-[#edf0f5] px-4 py-3.5 first:border-t-0">
      <div className="grid gap-2.5 md:grid-cols-2 md:gap-5">
        <div className="min-w-0">
          <span className={language}>{code[row.sourceLanguage]}</span>
          <p lang={row.sourceLanguage} className="break-words text-sm">
            {row.source}
          </p>
        </div>
        <div className="min-w-0">
          <span className={language}>{code[to]}</span>
          {draft === null ? (
            <p lang={to} className={`break-words text-sm ${row.translated ? 'font-semibold' : 'text-muted'}`}>
              {row.translated ?? t.none}
            </p>
          ) : (
            <textarea autoFocus aria-label={t.translation} lang={to} rows={3} maxLength={3000} value={draft} onChange={(e) => setDraft(e.target.value)} className={fieldClass} />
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
              {button('save', t.save, () => run({ action: 'edit', translated: draft }), true)}
            </>
          ) : (
            <>
              {row.status === 'approved' && button('reject', t.reject, () => run({ action: 'reject' }))}
              {row.status !== 'missing' && row.method !== 'rules' && button('reset', t.reset, () => run({ action: 'reset' }))}
              {button('edit', t.edit, () => setDraft(row.translated ?? ''))}
              {row.status !== 'approved' && row.translated && button('approve', t.approve, () => run({ action: 'approve' }), true)}
            </>
          )}
        </span>
      </div>
    </li>
  );
}
