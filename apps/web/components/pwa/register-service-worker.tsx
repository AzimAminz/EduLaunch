'use client';

import { useEffect } from 'react';

/** Registers the service worker (public/sw.js), which shows an offline notice when the network is down. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // Not supported here (private mode, insecure origin): the site works the same without it.
    });
  }, []);
  return null;
}
