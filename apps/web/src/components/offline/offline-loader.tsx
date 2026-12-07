'use client';

import dynamic from 'next/dynamic';

// Chargés après l'affichage de la page : le hors-ligne ne ralentit jamais l'ouverture d'un écran (budget de poids, docs/06)
export const OfflineSupportLazy = dynamic(() => import('./offline-support').then((m) => m.OfflineSupport), { ssr: false });
export const OfflineBannerLazy = dynamic(() => import('./offline-banner').then((m) => m.OfflineBanner), { ssr: false });
