'use client';

import { useState, useTransition } from 'react';
import { decideDraft, prepareDrafts } from '@/lib/admin/career-draft-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';
import type { CareerDraftStatus } from '@/lib/admin/api';
import { Meter } from './charts';
import { AdminIcon } from './icons';
import { Chip, IconText, buttonClass, iconButtonClass, type Tone } from './ui';

type T = Dictionary['admin']['careerDrafts'];

const TONE: Record<CareerDraftStatus, Tone> = { pending: 'warn', approved: 'ok', rejected: 'bad' };

/** Asks the text model for proposals for every field without careers. */
export function PrepareDrafts({ locale, t }: { locale: string; t: T }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex shrink-0 flex-col gap-1.5 sm:items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await prepareDrafts(locale);
            setMessage(r.ok ? { ok: true, text: format(t.prepared, { fields: r.fields, proposed: r.proposed }) } : { ok: false, text: t.errors[r.error] });
          })
        }
        className={buttonClass('secondary')}
      >
        <IconText icon="sparkle" busy={pending}>
          {pending ? t.preparing : t.prepare}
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

/** One proposed occupation with its status and the admin's decision. */
export function CareerDraftRow({ locale, nec, draft, t }: { locale: string; nec: string; draft: { code: string; title: string; unit: string; score: number; status: CareerDraftStatus }; t: T }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const decide = (status: CareerDraftStatus) =>
    start(async () => {
      const r = await decideDraft(locale, { nec, occupation: draft.code, status });
      setFailed(!r.ok);
    });
  return (
    <li className="flex items-center gap-3 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex min-w-0 flex-1 flex-col">
          <a href={`https://emasco.mohr.gov.my/masco/${draft.code.slice(0, 4)}`} target="_blank" rel="noreferrer" className={`text-sm font-semibold hover:underline ${draft.status === 'rejected' ? 'text-muted line-through' : ''}`}>
            {draft.title}
          </a>
          <p className="truncate text-[12px] text-muted">
            {draft.code} · {draft.unit}
          </p>
        </div>
        {/* How close the text model finds it to the field: a help to sort by, never a decision. */}
        <div className="flex w-28 shrink-0 items-center gap-2" title={format(t.score, { score: draft.score.toFixed(2) })}>
          <Meter value={Math.max(0, draft.score)} max={1} tone="info" label={format(t.score, { score: draft.score.toFixed(2) })} />
          <span className="text-[12px] tabular-nums text-muted">{draft.score.toFixed(2)}</span>
        </div>
        {failed && (
          <p role="alert" className="text-[12px] font-semibold text-bad-ink">
            {t.decideError}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {draft.status === 'pending' ? (
          <>
            <button key="reject" type="button" disabled={pending} onClick={() => decide('rejected')} aria-label={`${t.reject}: ${draft.title}`} title={t.reject} className={`${iconButtonClass} border border-line text-bad-ink hover:bg-bad-soft`}>
              <AdminIcon name="x" size={16} />
            </button>
            <button key="approve" type="button" disabled={pending} onClick={() => decide('approved')} aria-label={`${t.approve}: ${draft.title}`} title={t.approve} className={`${iconButtonClass} bg-ok-soft text-ok-ink hover:bg-ok hover:text-white`}>
              <AdminIcon name={pending ? 'spinner' : 'check'} size={16} />
            </button>
          </>
        ) : (
          <>
            <Chip tone={TONE[draft.status]} icon={draft.status === 'approved' ? 'check' : 'x'}>
              {t.status[draft.status]}
            </Chip>
            <button key="undo" type="button" disabled={pending} onClick={() => decide('pending')} aria-label={`${t.undo}: ${draft.title}`} title={t.undo} className={iconButtonClass}>
              <AdminIcon name={pending ? 'spinner' : 'undo'} size={16} />
            </button>
          </>
        )}
      </div>
    </li>
  );
}
