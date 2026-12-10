/**
 * PostgREST renvoie au plus 1000 lignes par requête, SANS erreur : une liste plus longue serait tronquée en silence
 * (et les totaux d'un bilan seraient faux). Ce helper relit par tranches jusqu'à épuisement.
 * `build` doit appliquer un `.order(...)` STABLE (clé unique en dernier) pour que les tranches ne se chevauchent pas.
 */
const PAGE = 1000;
const MAX_PAGES = 100; // garde-fou : 100 000 lignes

export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error } = await build(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
  throw new Error('Trop de lignes à charger.');
}

/**
 * Données de départ envoyées par le serveur pour une liste : une seule requête (donc au plus 1000 lignes).
 * Si elle est pleine, la liste est peut-être incomplète : on la marque « périmée » pour que l'écran la relise en entier
 * aussitôt (le contenu de départ s'affiche en attendant). Une liste plus courte est complète : aucune relecture.
 */
export function seed<T>(rows: T[] | undefined): { initialData: T[] | undefined; initialDataUpdatedAt: number | undefined } {
  return { initialData: rows, initialDataUpdatedAt: rows && rows.length >= PAGE ? 0 : undefined };
}
