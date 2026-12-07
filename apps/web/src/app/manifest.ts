import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'DevisPro',
    short_name: 'DevisPro',
    description: 'Devis, chantiers et factures du BTP',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#efece5',
    theme_color: '#cf4a0a',
    lang: 'fr',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Nouveau devis', url: '/devis?nouveau=1' },
      { name: 'Chantiers', url: '/chantiers' },
      { name: 'Factures', url: '/factures' },
    ],
  };
}
