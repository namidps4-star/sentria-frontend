import type { MetadataRoute } from 'next'

/* What Chrome, Edge and Android read to offer "Install SentrIA". The name is the brand, the same in
   French and English, so nothing here needs translating.
   i18n-ignore-start: brand name and colour codes */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'SentrIA',
    short_name: 'SentrIA',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#faf9f4',
    theme_color: '#faf9f4',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
/* i18n-ignore-end */
