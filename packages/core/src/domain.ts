export type TenantRole = 'owner' | 'admin' | 'member' | 'viewer';
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
export type ThreadStatus = 'open' | 'pending' | 'closed';
export type PlanCode = 'free' | 'starter' | 'pro' | 'enterprise';

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: 'Brouillon',
  sent: 'Envoyé',
  accepted: 'Accepté',
  rejected: 'Refusé',
  expired: 'Expiré',
};

export const THREAD_STATUS_LABEL: Record<ThreadStatus, string> = {
  open: 'Ouverte',
  pending: 'En attente',
  closed: 'Clôturée',
};

export const ROLE_LABEL: Record<TenantRole, string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  member: 'Membre',
  viewer: 'Lecteur',
};

export interface Country {
  code: string;
  name: string;
  currency: 'XOF' | 'XAF';
  /** Taux de TVA INDICATIF : à faire valider par un comptable avant usage commercial. */
  defaultTva: number;
}

export const COUNTRIES: readonly Country[] = [
  { code: 'TG', name: 'Togo', currency: 'XOF', defaultTva: 18 },
  { code: 'BJ', name: 'Bénin', currency: 'XOF', defaultTva: 18 },
  { code: 'CI', name: "Côte d'Ivoire", currency: 'XOF', defaultTva: 18 },
  { code: 'SN', name: 'Sénégal', currency: 'XOF', defaultTva: 18 },
  { code: 'BF', name: 'Burkina Faso', currency: 'XOF', defaultTva: 18 },
  { code: 'ML', name: 'Mali', currency: 'XOF', defaultTva: 18 },
  { code: 'NE', name: 'Niger', currency: 'XOF', defaultTva: 19 },
  { code: 'CM', name: 'Cameroun', currency: 'XAF', defaultTva: 19.25 },
  { code: 'GA', name: 'Gabon', currency: 'XAF', defaultTva: 18 },
];

export const countryByCode = (code: string | null | undefined): Country =>
  COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0]!;

/** Pourcentage d'utilisation (0–100) ; une limite `null` signifie « illimité ». */
export function usagePercent(used: number, limit: number | null): number | null {
  if (limit === null) return null;
  if (limit === 0) return 100;
  return Math.min(100, Math.round((used / limit) * 100));
}
