import type { MetadataRoute } from 'next';
import { APP_NAME } from '@devispro/core';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: APP_NAME,
    short_name: APP_NAME,
    description: 'Devis, chantiers et factures du BTP',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#eef2f7',
    theme_color: '#026cad',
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
