'use client';

import { useEffect, useState } from 'react';

/** The browser's install prompt (Chrome, Edge, Samsung Internet); Safari has none. */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

type State = 'checking' | 'installed' | 'ready' | 'ios' | 'other';

/**
 * "Pasang aplikasi": installs EduLaunch on the device where the browser offers it, explains Safari's "Add to Home
 * Screen" on iPhone and iPad, and says so when it is already installed.
 */
export function InstallApp({ t }: { t: { button: string; installed: string; ios: string; other: string } }) {
  const [state, setState] = useState<State>('checking');
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    // Read once the page is in the browser; the first render stays the same as the server's.
    queueMicrotask(() => setState(standalone ? 'installed' : ios ? 'ios' : 'other'));
    const offer = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
      setState('ready');
    };
    const done = () => {
      setPrompt(null);
      setState('installed');
    };
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', offer);
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  if (state === 'checking') return null;
  if (state === 'installed') return <p className="text-sm font-medium text-[#1f6b47]">{t.installed}</p>;
  if (state === 'ready' && prompt) {
    return (
      <button
        type="button"
        onClick={async () => {
          await prompt.prompt();
          const { outcome } = await prompt.userChoice;
          setPrompt(null);
          setState(outcome === 'accepted' ? 'installed' : 'other');
        }}
        className="inline-flex h-11 items-center self-start rounded-[12px] bg-navy px-5 text-sm font-semibold text-white transition-colors hover:bg-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
      >
        {t.button}
      </button>
    );
  }
  return <p className="text-sm text-muted">{state === 'ios' ? t.ios : t.other}</p>;
}
