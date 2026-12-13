'use client';

import { useState, useTransition } from 'react';
import { decideDraft, prepareDrafts } from '@/lib/admin/career-draft-actions';
import { format, type Dictionary } from '@/lib/i18n/locale';
import type { CareerDraftStatus } from '@/lib/admin/api';

type T = Dictionary['admin']['careerDrafts'];

const BADGE: Record<CareerDraftStatus, string> = { pending: 'bg-bg text-muted', approved: 'bg-mint text-[#145c3b]', rejected: 'bg-red/10 text-[#9c302b]' };
const button = 'inline-flex h-10 items-center rounded-[10px] px-3 text-sm font-semibold disabled:opacity-60';

/** Asks the text model for proposals for every field without careers. */
export function PrepareDrafts({ locale, t }: { locale: string; t: T }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await prepareDrafts(locale);
            setMessage(r.ok ? { ok: true, text: format(t.prepared, { fields: r.fields, proposed: r.proposed }) } : { ok: false, text: t.errors[r.error] });
          })
        }
        className={`${button} h-11 bg-navy px-5 text-white hover:bg-navy/90`}
      >
        {pending ? t.preparing : t.prepare}
      </button>
      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-sm font-semibold ${message.ok ? 'text-[#145c3b]' : 'text-[#9c302b]'}`}>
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
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${BADGE[draft.status]}`}>{t.status[draft.status]}</span>
          <a href={`https://emasco.mohr.gov.my/masco/${draft.code.slice(0, 4)}`} target="_blank" rel="noreferrer" className="text-[15px] font-semibold hover:underline">
            {draft.title}
          </a>
        </div>
        <p className="text-[12px] text-muted">
          {draft.code} · {draft.unit} · {format(t.score, { score: draft.score.toFixed(2) })}
        </p>
        {failed && (
          <p role="alert" className="text-[12px] font-semibold text-[#9c302b]">
            {t.decideError}
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-2">
        {draft.status === 'pending' ? (
          <>
            <button type="button" disabled={pending} onClick={() => decide('approved')} className={`${button} bg-navy text-white hover:bg-navy/90`}>
              {t.approve}
            </button>
            <button type="button" disabled={pending} onClick={() => decide('rejected')} className={`${button} border border-line bg-white hover:bg-bg`}>
              {t.reject}
            </button>
          </>
        ) : (
          <button type="button" disabled={pending} onClick={() => decide('pending')} className={`${button} border border-line bg-white hover:bg-bg`}>
            {t.undo}
          </button>
        )}
      </div>
    </li>
  );
}
