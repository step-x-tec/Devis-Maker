import { z } from 'zod';
import { DEFAULT_ACCENT, LOGO_DATA_URL, LOGO_MAX_CHARS, PRINT_TEMPLATES } from './model';

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const text = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max, `Au plus ${max} caractères`).nullable()).default(null);

/** Même bornes que les contraintes SQL de `company_profiles` (0008). */
export const companyProfileSchema = z.object({
  legal_name: text(160),
  tagline: text(160),
  address: text(400),
  phone: text(60),
  email: z.preprocess(emptyToNull, z.string().trim().toLowerCase().email('E-mail invalide').max(254).nullable()).default(null),
  website: text(200),
  tax_id: text(60),
  registration_no: text(60),
  payment_info: text(600),
  footer_text: text(600),
  logo: z
    .preprocess(emptyToNull, z.string().max(LOGO_MAX_CHARS, 'Logo trop lourd').regex(LOGO_DATA_URL, 'Logo invalide (PNG, JPEG ou WebP)').nullable())
    .default(null),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur invalide').transform((v) => v.toLowerCase()).default(DEFAULT_ACCENT),
  template: z.enum(PRINT_TEMPLATES.map((t) => t.id) as [string, ...string[]], { error: 'Modèle inconnu' }),
  show_signature: z.boolean(),
  show_amount_words: z.boolean(),
  show_breakdown: z.boolean(),
});
export type CompanyProfileInput = z.infer<typeof companyProfileSchema>;
