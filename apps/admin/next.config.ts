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
  transpilePackages: ['@devispro/core', '@devispro/db', '@devispro/ui'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, // le back-office ne doit jamais être indexé
          { key: 'Cache-Control', value: 'no-store' },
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
