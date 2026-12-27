/**
 * Le « + » de la barre du haut (téléphone) fait toujours « la chose à créer sur cette page » : une facture sur /factures,
 * un client sur /clients, etc. Pages sans création (rapports, aide, licence, réglages) : pas de « + ».
 * Chaque page ouvre sa fenêtre de création quand elle arrive avec `?nouveau=1` (voir `lib/use-create-intent.ts`).
 */
export interface CreateAction {
  /** Texte lu par les lecteurs d'écran et en info-bulle. */
  label: string;
  href: string;
}

const ACTIONS: Record<string, CreateAction> = {
  '/dashboard': { label: 'Nouveau devis', href: '/devis?nouveau=1' },
  '/devis': { label: 'Nouveau devis', href: '/devis?nouveau=1' },
  '/chantiers': { label: 'Démarrer un chantier', href: '/chantiers?nouveau=1' },
  '/factures': { label: 'Nouvelle facture', href: '/factures?nouveau=1' },
  '/modeles': { label: 'Nouveau modèle', href: '/modeles?nouveau=1' },
  '/clients': { label: 'Nouveau client', href: '/clients?nouveau=1' },
  '/catalogue': { label: 'Nouvel article', href: '/catalogue?nouveau=1' },
};

/** Action de création de la page affichée (null = aucune). Seules les pages de liste en ont une : une fiche (devis, chantier…) a ses propres commandes. */
export function createActionFor(pathname: string): CreateAction | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ACTIONS[path] ?? null;
}
