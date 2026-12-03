export const TEMPLATE_TRADES = ['gros-oeuvre', 'electricite', 'plomberie', 'finitions'] as const;
export type TemplateTrade = (typeof TEMPLATE_TRADES)[number];

export const TEMPLATE_TRADE_LABELS: Record<TemplateTrade, string> = {
  'gros-oeuvre': 'Gros œuvre / maçonnerie',
  electricite: 'Électricité',
  plomberie: 'Plomberie / sanitaire',
  finitions: 'Finitions',
};

export interface TemplateLine {
  label: string;
  unit: string;
  qty: number;
}

/**
 * Modèle intégré : structure d'un devis type, SANS prix (les prix dépendent du pays, de la ville et de la saison).
 * Les prix sont repris de la bibliothèque d'articles de l'entreprise quand la désignation existe, sinon laissés à 0.
 */
export interface BuiltinTemplate {
  id: string;
  trade: TemplateTrade;
  name: string;
  description: string;
  notes: string;
  lines: readonly TemplateLine[];
}

export const l = (label: string, unit: string, qty = 1): TemplateLine => ({ label, unit, qty });

export const STANDARD_NOTES =
  "Devis valable 30 jours. Acompte à la commande, solde à la réception des travaux. Les quantités sont estimatives et seront ajustées au métré réel.";
