'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AdminIcon } from './icons';

const VISIBLE_MS = 4500;
const EVENT = 'admin-toast';

interface Message {
  id: number;
  text: string;
  tone: 'ok' | 'bad';
}

/**
 * Says what an action did. The message is shown by the panel's shell, not by the part that asked for it, so it stays
 * when that part leaves the page (an answered question, an approved draft).
 */
export function toast(text: string, tone: Message['tone'] = 'ok') {
  window.dispatchEvent(new CustomEvent<Message>(EVENT, { detail: { id: Date.now(), text, tone } }));
}

/** `toast` for a form that stays on screen: `showKey` changes with every result (a timestamp), so saving twice says it twice. */
export function Toast({ showKey, children, tone = 'ok' }: { showKey: number | undefined; children: string; tone?: Message['tone'] }) {
  useEffect(() => {
    if (showKey) toast(children, tone);
    // Once per result; a change of wording alone is not a new message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showKey]);
  return null;
}

/** The one place messages appear: bottom centre, gone by themselves. Problems stay inside the page instead. */
export function ToastHost() {
  const [message, setMessage] = useState<Message | null>(null);
  useEffect(() => {
    const on = (e: Event) => setMessage((e as CustomEvent<Message>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message]);
  if (!message) return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex justify-center px-4 lg:bottom-8">
      <p role="status" key={message.id} className="toast-in pointer-events-auto flex max-w-[520px] items-center gap-3 rounded-[14px] bg-navy py-3 pl-3.5 pr-2 text-sm font-medium text-white shadow-[0_12px_32px_rgba(20,39,71,0.28)]">
        <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${message.tone === 'ok' ? 'bg-ok' : 'bg-bad'}`}>
          <AdminIcon name={message.tone === 'ok' ? 'check' : 'alert'} size={14} />
        </span>
        <span className="min-w-0 flex-1">{message.text}</span>
        <button type="button" aria-label="×" onClick={() => setMessage(null)} className="rounded-[8px] p-2 text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
          <AdminIcon name="x" size={14} />
        </button>
      </p>
    </div>,
    document.body,
  );
}
