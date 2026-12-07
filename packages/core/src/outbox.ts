/**
 * Règles pures de la boîte d'envoi (apps/web/src/lib/outbox.ts) : comment interpréter le résultat d'une écriture.
 * Isolées ici pour être testées sans réseau ni navigateur.
 */
export type WriteAction = 'insert' | 'update' | 'delete';
export type WriteMode = 'direct' | 'replay';
export type WriteOutcome = 'ok' | 'network' | 'refused';

/** Une erreur sans code SQL/PostgREST dont le texte évoque le réseau = pas de réponse du serveur (≠ refus du serveur). */
export function isNetworkError(e: { message?: string; code?: string | null }): boolean {
  return !e.code && /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|abort/i.test(e.message ?? '');
}

/**
 * - réseau : on garde l'écriture et on réessaiera ;
 * - refusée : le serveur a répondu non (droits, devis verrouillé, ligne introuvable…) → jamais rejouée à l'aveugle ;
 * - ok : appliquée (une insertion déjà passée lors d'un envoi précédent, 23505, et une suppression d'une ligne déjà partie comptent comme réussies en rejeu).
 */
export function classifyWrite(
  action: WriteAction,
  mode: WriteMode,
  res: { error: { message?: string; code?: string | null } | null; rows: number },
): WriteOutcome {
  if (res.error) {
    if (isNetworkError(res.error)) return 'network';
    if (mode === 'replay' && action === 'insert' && res.error.code === '23505') return 'ok';
    return 'refused';
  }
  if (action !== 'insert' && res.rows === 0) return action === 'delete' && mode === 'replay' ? 'ok' : 'refused';
  return 'ok';
}
