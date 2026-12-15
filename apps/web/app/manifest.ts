import type { MetadataRoute } from 'next';

/** Lets students install EduLaunch on a phone's home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EduLaunch',
    short_name: 'EduLaunch',
    description: 'Rancang pengajian dan kerjaya selepas sekolah dengan data rasmi.',
    lang: 'ms',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f5f6fa',
    theme_color: '#142747',
    icons: [
      { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
