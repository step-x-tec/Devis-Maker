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
    statusLabel: { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', rejected: 'Rejected', expired: 'Expired' },
  },
};

export const isDocLang = (v: unknown): v is DocLang => v === 'fr' || v === 'en';
