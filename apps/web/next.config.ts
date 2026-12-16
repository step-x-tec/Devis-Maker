import type { NextConfig } from 'next';

// Garde-fou de build : tout ce qui porte le préfixe NEXT_PUBLIC_ est copié dans le code envoyé au navigateur.
// Un build qui y trouverait une clé privilégiée (clé administrateur, clé d'API…) est refusé.
import { findUnsafePublicEnv } from '../../packages/core/src/security/supabase-key';

const unsafe = findUnsafePublicEnv(process.env);
if (unsafe.length > 0) {
  throw new Error(`SÉCURITÉ — build refusé :\n- ${unsafe.join('\n- ')}`);
}

/**
 * La Content-Security-Policy (avec nonce par requête) est posée par `src/middleware.ts` : voir `buildCsp` dans
 * `packages/core/src/security/csp.ts`. Les autres en-têtes de sécurité, statiques, sont ici.
 */

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Cache de navigation du navigateur : revenir sur un écran déjà vu dans les 30 dernières secondes ne refait pas d'appel serveur
  experimental: { staleTimes: { dynamic: 30, static: 180 } },
  transpilePackages: ['@devispro/core', '@devispro/db', '@devispro/ui'],
  async headers() {
    return [
      {
        // Le service worker doit toujours être revérifié (sinon une version défectueuse resterait des jours chez l'utilisateur)
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, max-age=0, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
        ],
      },
    ];
  },
};

export default config;
