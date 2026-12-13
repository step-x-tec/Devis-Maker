/**
 * Facture pro forma : lecture de l'instantané enregistré à l'émission (migration 0014) et conversion en source d'impression.
 * Les montants viennent de l'instantané (figés par la base) : rien n'est recalculé à partir du devis actuel.
 */
import { z } from 'zod';
import type { QuoteStatus } from './domain';
import { parseIssuer, parseRecipient } from './print/invoice';
import type { PrintProfileInput, PrintSource } from './print/model';

export type ProformaStatus = 'draft' | 'issued' | 'converted' | 'void';

export const PROFORMA_STATUS_LABEL: Record<ProformaStatus, string> = {
  draft: 'Brouillon',
  issued: 'Émise',
  converted: 'Convertie en facture',
  void: 'Annulée',
};

const num = z.union([z.number(), z.string()]).transform((v) => Number(v));
const snapshotSchema = z.object({
  quote: z.object({
    number: z.string(),
    title: z.string(),
    currency: z.string(),
    tva_rate: num,
    discount_pct: num,
    numbering: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    subtotal: num,
    discount_amount: num,
    tax_amount: num,
    total: num,
  }),
  items: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      unit: z.string(),
      qty: num,
      unit_price: num,
      breakdown: z.unknown().optional(),
      kind: z.enum(['article', 'labor']).optional(),
      pct: z.union([z.number(), z.string(), z.null()]).optional(),
      position: z.number().optional(),
      section_id: z.string().nullable().optional(),
      client_supplied: z.boolean().optional(),
    }),
  ),
  sections: z.array(z.object({ id: z.string(), title: z.string(), position: z.number() })),
});
export type ProformaSnapshot = z.output<typeof snapshotSchema>;

/** `null` si l'instantané est absent (brouillon) ou illisible. */
export function parseProformaSnapshot(v: unknown): ProformaSnapshot | null {
  const r = snapshotSchema.safeParse(v);
  return r.success ? r.data : null;
}

export interface ProformaRowInput {
  number: string | null;
  status: ProformaStatus;
  valid_until: string | null;
  issued_on: string | null;
  notes: string | null;
  snapshot: unknown;
  issuer: unknown;
  recipient: unknown;
}

/**
 * Source d'impression d'une pro forma ÉMISE (ou convertie/annulée : l'instantané existe). `null` pour un brouillon.
 * Identité légale et client : ceux figés à l'émission ; le style (logo, couleur, modèle) : celui du profil actuel.
 */
export function proformaToPrintSource(
  pf: ProformaRowInput,
  opts: { lang: PrintSource['lang']; tenantName: string; style: PrintProfileInput | null },
): PrintSource | null {
  const snap = parseProformaSnapshot(pf.snapshot);
  if (!snap || !pf.number) return null;
  const issuer = parseIssuer(pf.issuer);
  const recipient = parseRecipient(pf.recipient);
  const live = opts.style;
  const profile: PrintProfileInput | null = issuer
    ? {
        legal_name: issuer.legal_name,
        tagline: issuer.tagline,
        address: issuer.address,
        phone: issuer.phone,
        email: issuer.email,
        website: issuer.website,
        tax_id: issuer.tax_id,
        registration_no: issuer.registration_no,
        payment_info: issuer.payment_info,
        footer_text: issuer.footer_text,
        logo: live?.logo ?? null,
        accent: live?.accent ?? '#1e3a8a',
        template: live?.template ?? 'classique',
        show_signature: live?.show_signature ?? true,
        show_amount_words: live?.show_amount_words ?? true,
        show_breakdown: live?.show_breakdown ?? false,
      }
    : live;
  return {
    lang: opts.lang,
    kind: 'proforma',
    reference: snap.quote.number,
    tenantName: issuer?.name ?? opts.tenantName,
    profile,
    client: recipient ? { name: recipient.name, address: recipient.address, phone: recipient.phone, email: recipient.email, tax_id: recipient.tax_id } : null,
    quote: {
      number: pf.number,
      title: snap.quote.title,
      status: 'sent' as QuoteStatus,
      numbering: snap.quote.numbering ?? null,
      issued_on: pf.issued_on,
      valid_until: pf.valid_until,
      currency: snap.quote.currency,
      notes: pf.notes?.trim() ? pf.notes : snap.quote.notes ?? null,
      subtotal: snap.quote.subtotal,
      discount_pct: snap.quote.discount_pct,
      discount_amount: snap.quote.discount_amount,
      tva_rate: snap.quote.tva_rate,
      tax_amount: snap.quote.tax_amount,
      total: snap.quote.total,
    },
    items: snap.items.map((i) => ({ ...i, breakdown: i.breakdown ?? null })),
    sections: snap.sections,
    translation: null,
  };
}
