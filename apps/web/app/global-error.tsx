'use client';

import { useEffect } from 'react';

// Replaces the root layout when it fails, so it has its own <html>, plain styles and both languages.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="ms">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', background: '#f5f6fa', color: '#142747' }}>
        <main role="alert" style={{ maxWidth: 560, margin: '64px auto', padding: 32, background: '#fff', borderRadius: 22 }}>
          <h1 style={{ fontSize: 24, margin: '0 0 8px' }}>Ada masalah. Cuba lagi sebentar.</h1>
          <p style={{ margin: '0 0 20px', color: '#5b6478' }}>Something went wrong. Please try again shortly.</p>
          <button type="button" onClick={() => retry()} style={{ height: 44, padding: '0 20px', borderRadius: 12, border: 0, background: '#142747', color: '#fff', fontWeight: 600 }}>
            Cuba lagi / Try again
          </button>
        </main>
      </body>
    </html>
  );
}
