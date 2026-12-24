import type { QuoteStatus } from '../domain';

export type DocLang = 'fr' | 'en';

export interface DocLabels {
  locale: string;
  quote: string;
  issuedOn: string;
  validUntil: string;
  client: string;
  subject: string;
  status: string;
  taxId: string;
  description: string;
  qty: string;
  unit: string;
  unitPrice: string;
  total: string;
  subtotal: string;
  discount: string;
  vat: string;
  totalInclVat: string;
  terms: string;
  company: string;
  approval: string;
  lineNo: string;
  amountWordsLead: string;
  payment: string;
  taxIdShort: string;
  registration: string;
  breakdownTitle: string;
  directCost: string;
  overhead: string;
  margin: string;
  unitPriceShort: string;
  laborTitle: string;
  articlesSubtotal: string;
  laborSubtotal: string;
  /** Total d'un lot (« Total lot ») et libellé des lignes sans lot quand le devis a des lots. */
  lotTotal: string;
  /** Facture pro forma : titre du document et mention obligatoire « sans valeur de facture ». */
  proforma: string;
  proformaNotice: string;
  /** Phrase du montant en lettres pour une pro forma (« Arrêtée la présente… »). */
  proformaWordsLead: string;
  /** Avenant : titre du document, phrase du montant en lettres, « moins » (total négatif), rappel du marché, devis d'origine. */
  amendment: string;
  amendmentWordsLead: string;
  minus: string;
  amendmentMarket: string;
  amendmentOf: string;
  amendmentPlus: string;
  amendmentMinus: string;
  quoteRef: string;
  otherLines: string;
  ofArticles: string;
  /** Ligne achetée par le client : à la place du montant. */
  clientSupplied: string;
  page: string;
  kinds: Record<'material' | 'labor' | 'equipment' | 'other', string>;
  statusLabel: Record<QuoteStatus, string>;
}

/** Libellés FIXES du document imprimé (ce ne sont pas du contenu du devis : ils ne passent jamais par le modèle). */
export const DOC_LABELS: Record<DocLang, DocLabels> = {
  fr: {
    locale: 'fr-FR',
    quote: 'DEVIS',
    issuedOn: 'Émis le',
    validUntil: "Valable jusqu'au",
    client: 'Client',
    subject: 'Objet',
    status: 'Statut',
    taxId: 'N° fiscal',
    description: 'Désignation',
    qty: 'Qté',
    unit: 'Unité',
    unitPrice: 'Prix unitaire',
    total: 'Total',
    subtotal: 'Sous-total',
    discount: 'Remise',
    vat: 'TVA',
    totalInclVat: 'Total TTC',
    terms: 'Conditions',
    company: "L'entreprise",
    approval: 'Bon pour accord (date, signature)',
    lineNo: 'N°',
    amountWordsLead: 'Arrêté le présent devis à la somme de',
    payment: 'Règlement',
    taxIdShort: 'NIF',
    registration: 'RCCM',
    breakdownTitle: 'Annexe : détail des prix',
    directCost: 'Déboursé sec',
    overhead: 'Frais généraux',
    margin: 'Marge',
    unitPriceShort: 'P.U.',
    laborTitle: "Main d'œuvre",
    articlesSubtotal: 'Sous-total articles',
    laborSubtotal: "Sous-total main d'œuvre",
    lotTotal: 'Total',
    proforma: 'Facture pro forma',
    proformaNotice: 'Document sans valeur de facture : la facture définitive sera établie à l’exécution de la commande.',
    proformaWordsLead: 'Arrêtée la présente facture pro forma à la somme de',
    amendment: 'Avenant',
    amendmentWordsLead: 'Arrêté le présent avenant à la somme de',
    minus: 'Moins',
    amendmentMarket: 'Montant du marché après cet avenant (devis et avenants acceptés)',
    amendmentOf: 'Avenant au devis',
    amendmentPlus: 'Plus-value',
    amendmentMinus: 'Moins-value',
    quoteRef: 'Réf. devis',
    otherLines: 'Autres prestations',
    ofArticles: 'des articles',
    clientSupplied: 'Fourni par le client',
    page: 'Page',
    kinds: { material: 'Matériaux', labor: "Main d'œuvre", equipment: 'Matériel', other: 'Divers' },
    statusLabel: { draft: 'Brouillon', sent: 'Envoyé', accepted: 'Accepté', rejected: 'Refusé', expired: 'Expiré' },
  },
  en: {
    locale: 'en-GB',
    quote: 'QUOTATION',
    issuedOn: 'Issued on',
    validUntil: 'Valid until',
    client: 'Client',
    subject: 'Subject',
    status: 'Status',
    taxId: 'Tax ID',
    description: 'Description',
    qty: 'Qty',
    unit: 'Unit',
    unitPrice: 'Unit price',
    total: 'Total',
    subtotal: 'Subtotal',
    discount: 'Discount',
    vat: 'VAT',
    totalInclVat: 'Total incl. VAT',
    terms: 'Terms and conditions',
    company: 'The contractor',
    approval: 'Approved and accepted (date, signature)',
    lineNo: 'No.',
    amountWordsLead: 'This quotation is closed at the sum of',
    payment: 'Payment',
    taxIdShort: 'Tax ID',
    registration: 'Reg. no.',
    breakdownTitle: 'Appendix: price breakdown',
    directCost: 'Direct cost',
    overhead: 'Overheads',
    margin: 'Margin',
    unitPriceShort: 'U.P.',
    laborTitle: 'Labour',
    articlesSubtotal: 'Materials subtotal',
    laborSubtotal: 'Labour subtotal',
    lotTotal: 'Total',
    proforma: 'Proforma invoice',
    proformaNotice: 'This proforma invoice is not a tax invoice: the final invoice will be issued when the order is fulfilled.',
    proformaWordsLead: 'This proforma invoice is closed at the sum of',
    amendment: 'Amendment',
    amendmentWordsLead: 'This amendment is closed at the sum of',
    minus: 'Minus',
    amendmentMarket: 'Contract value after this amendment (quote and accepted amendments)',
    amendmentOf: 'Amendment to quote',
    amendmentPlus: 'Addition',
    amendmentMinus: 'Deduction',
    quoteRef: 'Quote ref.',
    otherLines: 'Other items',
    ofArticles: 'of materials',
    clientSupplied: 'Supplied by client',
    page: 'Page',
    kinds: { material: 'Materials', labor: 'Labour', equipment: 'Equipment', other: 'Other' },
    statusLabel: { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', rejected: 'Rejected', expired: 'Expired' },
  },
};

export const isDocLang = (v: unknown): v is DocLang => v === 'fr' || v === 'en';
