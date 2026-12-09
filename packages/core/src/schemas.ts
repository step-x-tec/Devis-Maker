import { z } from 'zod';

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const optionalText = (max: number) =>
  z.preprocess(emptyToNull, z.string().trim().max(max).nullable()).default(null);

export const passwordSchema = z
  .string()
  .min(10, 'Au moins 10 caractères')
  .max(72, 'Au plus 72 caractères')
  .regex(/[a-z]/, 'Ajoutez une minuscule')
  .regex(/[A-Z]/, 'Ajoutez une majuscule')
  .regex(/[0-9]/, 'Ajoutez un chiffre');

export const emailSchema = z.string().trim().toLowerCase().email('E-mail invalide').max(254);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Mot de passe requis'),
});

export const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const onboardingSchema = z.object({
  name: z.string().trim().min(2, 'Au moins 2 caractères').max(120, 'Au plus 120 caractères'),
  country: z.string().length(2),
  currency: z.enum(['XOF', 'XAF']),
});

export const clientSchema = z.object({
  name: z.string().trim().min(1, 'Nom requis').max(160),
  email: z.preprocess(emptyToNull, emailSchema.nullable()).default(null),
  phone: optionalText(40),
  address: optionalText(400),
  tax_id: optionalText(60),
  notes: optionalText(4000),
});
export type ClientInput = z.infer<typeof clientSchema>;

export const quoteCreateSchema = z.object({
  title: z.string().trim().min(1, 'Titre requis').max(200),
  client_id: z.preprocess(emptyToNull, z.string().uuid().nullable()).default(null),
});

export const quoteHeaderSchema = z.object({
  title: z.string().trim().min(1, 'Titre requis').max(200),
  client_id: z.preprocess(emptyToNull, z.string().uuid().nullable()).default(null),
  tva_rate: z.coerce.number().min(0).max(100),
  discount_pct: z.coerce.number().min(0).max(100),
  valid_until: z.preprocess(emptyToNull, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()).default(null),
  notes: optionalText(4000),
});

export const quoteItemSchema = z.object({
  label: z.string().trim().min(1, 'Désignation requise').max(300),
  unit: z.string().trim().min(1).max(20).default('u'),
  qty: z.coerce.number().min(0, 'Quantité ≥ 0').max(999_999_999),
  unit_price: z.coerce.number().min(0, 'Prix ≥ 0').max(99_999_999_999),
  /** Article ou main d'œuvre (isolée des articles). */
  kind: z.enum(['article', 'labor']).default('article'),
  /** Main d'œuvre en % des articles (null = montant fixe). Jamais sur un article. */
  pct: z.coerce.number().min(0, 'Pourcentage ≥ 0').max(1000, 'Pourcentage ≤ 1000').nullable().default(null),
}).refine((v) => v.pct === null || v.kind === 'labor', { message: 'Seule la main d\'œuvre peut être en pourcentage', path: ['pct'] });
export type QuoteItemInput = z.infer<typeof quoteItemSchema>;

export const catalogItemSchema = z.object({
  label: z.string().trim().min(1, 'Désignation requise').max(300),
  unit: z.string().trim().min(1, 'Unité requise').max(20).default('u'),
  unit_price: z.coerce.number().min(0, 'Prix ≥ 0').max(99_999_999_999),
  category: z
    .string()
    .trim()
    .max(80)
    .transform((v) => v || null)
    .nullable()
    .default(null),
  label_en: z
    .string()
    .trim()
    .max(300)
    .transform((v) => v || null)
    .nullable()
    .default(null),
});
export type CatalogItemInput = z.infer<typeof catalogItemSchema>;

export const glossaryTermSchema = z.object({
  source: z.string().trim().min(1, 'Terme français requis').max(120),
  target: z.string().trim().min(1, 'Équivalent anglais requis').max(160),
});
export type GlossaryTermInput = z.infer<typeof glossaryTermSchema>;

export const laborRateSchema = z.object({
  trade: z.string().trim().min(1, 'Métier requis').max(80),
  unit: z.enum(['h', 'j']),
  rate: z.coerce.number().min(0, 'Taux ≥ 0').max(99_999_999_999),
});
export type LaborRateInput = z.infer<typeof laborRateSchema>;

export const templateSaveSchema = z.object({
  name: z.string().trim().min(1, 'Nom requis').max(120),
  trade: z
    .string()
    .trim()
    .max(40)
    .transform((v) => v || null)
    .nullable()
    .default(null),
});
export type TemplateSaveInput = z.infer<typeof templateSaveSchema>;

/** Édition d'un modèle : mêmes bornes que les contraintes SQL de `quote_templates` / `quote_template_items`. */
export const templateEditSchema = templateSaveSchema.extend({
  notes: z
    .string()
    .trim()
    .max(4000, 'Conditions : 4000 caractères au plus')
    .transform((v) => v || null)
    .nullable()
    .default(null),
});
export type TemplateEditInput = z.infer<typeof templateEditSchema>;

export const templateLineSchema = z.object({
  label: z.string().trim().min(1, 'Désignation requise').max(300, 'Désignation : 300 caractères au plus'),
  unit: z.string().trim().max(20, 'Unité : 20 caractères au plus'),
  qty: z.coerce.number({ error: 'Quantité invalide' }).finite().min(0, 'Quantité ≥ 0').max(999_999_999.999, 'Quantité trop grande'),
  unit_price: z.coerce.number({ error: 'Prix invalide' }).finite().min(0, 'Prix ≥ 0').max(999_999_999_999.99, 'Prix trop élevé'),
});
export type TemplateLineInput = z.infer<typeof templateLineSchema>;

/** Les clés sont normalisées côté serveur (tirets/casse ignorés) ; on vérifie seulement la forme. */
export const licenseKeySchema = z
  .string()
  .trim()
  .min(8, 'Clé trop courte')
  .max(64, 'Clé trop longue')
  .regex(/^[A-Za-z0-9\- ]+$/, 'Caractères non autorisés');

export const supportThreadSchema = z.object({
  subject: z.string().trim().min(1, 'Sujet requis').max(200),
  body: z.string().trim().min(1, 'Message requis').max(4000),
});

export const supportMessageSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export const generateLicensesSchema = z.object({
  plan: z.enum(['starter', 'pro', 'enterprise']),
  duration_days: z.coerce.number().int().min(1).max(3660),
  qty: z.coerce.number().int().min(1).max(200),
});
