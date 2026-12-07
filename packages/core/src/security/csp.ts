/**
 * Content-Security-Policy avec nonce : seuls les scripts portant le nonce de la requête (et ceux qu'ils
 * chargent, via 'strict-dynamic') s'exécutent. Un script injecté par une faille XSS est bloqué.
 * `style-src` garde 'unsafe-inline' (styles injectés par le framework ; risque d'exécution de code nul).
 */
export interface CspOptions {
  nonce: string;
  /** Hôte du projet Supabase (ex. abc.supabase.co) : seul domaine externe autorisé pour les données. */
  supabaseHost: string;
  development?: boolean;
}

export function buildCsp({ nonce, supabaseHost, development = false }: CspOptions): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://${supabaseHost}`,
    "font-src 'self' data:",
    `connect-src 'self' https://${supabaseHost} wss://${supabaseHost}`,
    // Le service worker (hors connexion) est un fichier de notre origine ; 'strict-dynamic' ignore 'self' pour les scripts, d'où cette ligne
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(development ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

/** Nonce imprévisible (128 bits) — `crypto` est disponible dans le runtime Edge comme dans Node 22. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
