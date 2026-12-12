import 'server-only';
import { PRICE_TOKEN_RE, rfqViewSchema, type RfqView } from '@devispro/core';
import { getSupabaseEnv } from './env';

export type RfqLookup = { ok: true; view: RfqView } | { ok: false; reason: 'not_found' | 'unavailable' };

/**
 * Lecture d'une demande de prix par son jeton, SANS session : appel direct de la fonction `rfq_get` avec la clé publique.
 * Aucune donnée n'est mise en cache (le jeton est un secret) et un jeton mal formé n'atteint même pas la base.
 */
export async function lookupRfq(token: string): Promise<RfqLookup> {
  if (!PRICE_TOKEN_RE.test(token)) return { ok: false, reason: 'not_found' };
  const { url, anonKey } = getSupabaseEnv();
  let res: Response;
  try {
    res = await fetch(`${url}/rest/v1/rpc/rfq_get`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
      cache: 'no-store',
    });
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return { ok: false, reason: /rfq_not_found/.test(text) ? 'not_found' : 'unavailable' };
  }
  const parsed = rfqViewSchema.safeParse(await res.json().catch(() => null));
  return parsed.success ? { ok: true, view: parsed.data } : { ok: false, reason: 'unavailable' };
}
