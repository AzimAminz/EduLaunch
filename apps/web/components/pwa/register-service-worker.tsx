'use client';

import { useEffect } from 'react';

/**
 * Registers the service worker (public/sw.js), which shows an offline notice when the network is down.
 * Not in development: there a stopped or restarting dev server would show the offline notice, and an old worker
 * from an earlier run is removed.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') {
      void navigator.serviceWorker.getRegistrations().then((all) => all.forEach((r) => void r.unregister()));
      return;
    }
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
      // Not supported here (private mode, insecure origin): the site works the same without it.
    });
  }, []);
  return null;
}
