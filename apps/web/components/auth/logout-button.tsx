'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { Modal } from '@/components/ui/modal';
import { signOut } from '@/lib/auth/actions';
import type { Dictionary, Locale } from '@/lib/i18n/locale';

type Copy = Dictionary['auth']['logoutConfirm'];

/**
 * Trigger button for logging out that asks for confirmation first inside the shared Modal
 * (role="alertdialog", dimmed backdrop, focus trap, Escape/backdrop close, focus return).
 */
export function LogoutButton({
  locale,
  label,
  copy,
  className,
  ariaLabel,
  title,
  children,
}: {
  locale: Locale;
  label: string;
  copy: Copy;
  className?: string;
  ariaLabel?: string;
  title?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  const confirmLogout = () => {
    const data = new FormData();
    data.set('locale', locale);
    start(async () => {
      await signOut(data);
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ariaLabel ?? label}
        title={title}
        className={className}
      >
        {children}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        alert
        busy={pending}
        tone="danger"
        title={copy.title}
        description={copy.message}
        icon={
          <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        }
        footer={
          <>
            <button
              type="button"
              data-autofocus
              disabled={pending}
              onClick={() => setOpen(false)}
              className="inline-flex h-11 items-center justify-center rounded-[12px] border border-line bg-white px-4 text-sm font-semibold text-navy transition-colors hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50 disabled:opacity-60"
            >
              {copy.cancel}
            </button>
            <button
              type="button"
              disabled={pending}
              aria-busy={pending || undefined}
              onClick={confirmLogout}
              className="inline-flex h-11 items-center justify-center rounded-[12px] bg-[#b33a35] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#9c302b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b33a35]/50 disabled:opacity-60"
            >
              {pending ? copy.pending : copy.confirm}
            </button>
          </>
        }
      />
    </>
  );
}
