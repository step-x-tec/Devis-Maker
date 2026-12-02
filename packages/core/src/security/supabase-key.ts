/**
 * Garde-fous sur les clés Supabase exposées au navigateur.
 *
 * La clé `anon` / « publishable » est publique par conception (la sécurité vient de RLS).
 * La clé `service_role` / « secret » contourne RLS : si elle est collée par erreur dans une variable
 * `NEXT_PUBLIC_*`, elle est copiée dans le code envoyé à TOUS les visiteurs. Ces fonctions détectent ce cas.
 * Aucune dépendance : utilisable dans le middleware (Edge), le navigateur, le serveur et les scripts.
 */

export type SupabaseKeyKind = 'anon' | 'publishable' | 'service_role' | 'secret' | 'unknown';

function decodeJwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const role = (JSON.parse(json) as { role?: unknown }).role;
    return typeof role === 'string' ? role : null;
  } catch {
    return null;
  }
}

/** Identifie le type d'une clé Supabase (ancien format JWT ou nouveau format `sb_…`). */
export function inspectSupabaseKey(key: string): SupabaseKeyKind {
  const k = key.trim();
  if (k.startsWith('sb_secret_')) return 'secret';
  if (k.startsWith('sb_publishable_')) return 'publishable';
  const role = decodeJwtRole(k);
  if (role === 'service_role') return 'service_role';
  if (role === 'anon') return 'anon';
  return 'unknown';
}

/** Lève une erreur si la valeur est une clé privilégiée (jamais acceptable côté navigateur). */
export function assertPublicSupabaseKey(key: string): void {
  const kind = inspectSupabaseKey(key);
  if (kind === 'service_role' || kind === 'secret') {
    throw new Error(
      "SÉCURITÉ : NEXT_PUBLIC_SUPABASE_ANON_KEY contient une clé privilégiée (service_role / secret). " +
        "Utilisez la clé « anon » (publique) et révoquez immédiatement la clé exposée dans Supabase → Settings → API Keys.",
    );
  }
}

/** HTTPS obligatoire (HTTP toléré uniquement vers la machine locale pour le développement). */
export function assertSupabaseUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL n\'est pas une URL valide.');
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL doit utiliser https:// (http:// n\'est toléré que pour localhost).');
  }
  if (url.username || url.password) throw new Error('NEXT_PUBLIC_SUPABASE_URL ne doit contenir aucun identifiant.');
  return url;
}

const SENSITIVE_NAME = /(SECRET|SERVICE|PRIVATE|PASSWORD|PASSWD|TOKEN|GROQ|CREDENTIAL)/i;
/** Valeurs qui ressemblent à un secret, quel que soit le nom de la variable. */
const SECRET_VALUE = [/^gsk_[A-Za-z0-9]{20,}/, /^sb_secret_/, /^sk-[A-Za-z0-9_-]{20,}/, /^ghp_[A-Za-z0-9]{20,}/];

/**
 * Parcourt les variables d'environnement et renvoie les problèmes liés à `NEXT_PUBLIC_*`
 * (tout ce qui porte ce préfixe est copié dans le code envoyé au navigateur).
 */
export function findUnsafePublicEnv(env: Record<string, string | undefined>): string[] {
  const problems: string[] = [];
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith('NEXT_PUBLIC_') || !value) continue;
    if (SENSITIVE_NAME.test(name)) problems.push(`${name} : le nom suggère un secret, or toute variable NEXT_PUBLIC_ est publique.`);
    if (/KEY$/i.test(name) && !/(ANON|PUBLISHABLE)_KEY$/i.test(name)) problems.push(`${name} : seule la clé anon/publishable peut être publique.`);
    const kind = inspectSupabaseKey(value);
    if (kind === 'service_role' || kind === 'secret') problems.push(`${name} : contient une clé Supabase privilégiée (${kind}).`);
    if (SECRET_VALUE.some((re) => re.test(value.trim()))) problems.push(`${name} : la valeur ressemble à un secret (clé d'API).`);
  }
  return problems;
}
