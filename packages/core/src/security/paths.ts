/** Correspondance d'un chemin avec une liste : exacte ou sous-chemin (`/login` ≠ `/loginx`). */
export function matchesPath(path: string, prefixes: readonly string[]): boolean {
  return prefixes.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : p + '/'));
}

/**
 * Chemin de retour après connexion : uniquement un chemin interne.
 * Refuse `//hôte`, `/\hôte` (interprété comme `//` par les navigateurs), les schémas et les caractères de contrôle.
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw || !raw.startsWith('/')) return fallback;
  if (raw.startsWith('//') || raw.includes('\\') || /[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  return raw;
}
