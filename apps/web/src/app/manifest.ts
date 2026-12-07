import type { MetadataRoute } from 'next';

// Les icônes PNG (192/512) sont à ajouter dans /public avant la mise en production (voir docs/04_ROADMAP.md, phase 5).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'DevisPro',
    short_name: 'DevisPro',
    description: 'Devis BTP professionnels',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#efece5',
    theme_color: '#cf4a0a',
    lang: 'fr',
  };
}
