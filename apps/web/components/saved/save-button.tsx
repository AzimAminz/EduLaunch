'use client';

import { useState, useTransition } from 'react';
import { Modal } from '@/components/ui/modal';
import { format, type Dictionary, type Locale } from '@/lib/i18n/locale';
import { setProgrammeSaved } from '@/lib/profile/saved-actions';

type T = Dictionary['saved']['button'];

/**
 * Saves or unsaves a programme. Saving happens at once; unsaving asks first in a confirmation dialog so a student
 * does not lose a saved programme by accident. Goes back if the request fails, with the reason below.
 */
export function SaveButton({
  locale,
  programId,
  programName,
  initialSaved,
  t,
  tone = 'light',
  className = '',
}: {
  locale: Locale;
  programId: string;
  programName?: string;
  initialSaved: boolean;
  t: T;
  tone?: 'light' | 'outline' | 'dark' | 'icon' | 'bare';
  className?: string;
}) {
  const [saved, setSaved] = useState(initialSaved);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commit = (next: boolean) => {
    setSaved(next);
    setError(null);
    start(async () => {
      const result = await setProgrammeSaved(locale, programId, next);
      if (!result.ok) {
        setSaved(!next);
        setError(result.error === 'limit' ? t.limit : t.error);
      }
    });
  };
  const onClick = () => {
    if (saved) setConfirming(true);
    else commit(true);
  };
  const confirmRemove = () => {
    setConfirming(false);
    commit(false);
  };
  const icon = tone === 'icon' || tone === 'bare';
  const look =
    tone === 'bare'
      ? 'text-navy hover:bg-bg'
      : icon
      ? saved
        ? 'bg-navy text-white'
        : 'bg-white/90 text-navy ring-1 ring-line hover:bg-blue'
      : tone === 'dark'
      ? saved
        ? 'bg-yellow text-navy'
        : 'bg-white/10 text-white hover:bg-white/20'
      : tone === 'outline'
        ? saved
          ? 'border border-navy bg-navy text-white'
          : 'border border-line bg-white hover:bg-bg'
        : saved
          ? 'bg-navy text-white'
          : 'bg-bg hover:bg-blue';
  return (
    <span className={`relative z-10 inline-flex flex-col ${className}`}>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={saved}
        aria-busy={pending || undefined}
        aria-label={icon ? (saved ? t.saved : t.save) : undefined}
        title={icon ? (saved ? t.saved : t.save) : undefined}
        className={`inline-flex h-11 items-center justify-center gap-2 text-sm font-semibold transition-colors ${icon ? 'w-11 rounded-full' : 'rounded-[12px] px-4'} ${look}`}
      >
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
          <path d="M6 3h12v18l-6-4-6 4z" />
        </svg>
        {!icon && (saved ? t.saved : t.save)}
      </button>
      {error && (
        <span role="alert" className={`mt-1 text-[12px] text-[#b33a35] ${icon ? 'absolute right-0 top-full w-48 rounded-[8px] bg-white p-2 shadow-lg' : ''}`}>
          {error}
        </span>
      )}
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        alert
        tone="danger"
        title={t.confirmRemove.title}
        description={programName ? format(t.confirmRemove.body, { name: programName }) : t.confirmRemove.bodyGeneric}
        icon={
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M6 3h12v18l-6-4-6 4z" />
          </svg>
        }
        footer={
          <>
            <button
              type="button"
              data-autofocus
              onClick={() => setConfirming(false)}
              className="inline-flex h-11 items-center justify-center rounded-[12px] border border-line bg-white px-4 text-sm font-semibold text-navy hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50"
            >
              {t.confirmRemove.cancel}
            </button>
            <button
              type="button"
              onClick={confirmRemove}
              className="inline-flex h-11 items-center justify-center rounded-[12px] bg-[#b33a35] px-4 text-sm font-semibold text-white hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50"
            >
              {t.confirmRemove.confirm}
            </button>
          </>
        }
      />
    </span>
  );
}
