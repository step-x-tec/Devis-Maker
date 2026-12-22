/**
 * Journal de chantier et réserves (migration 0019). Aucun montant ici : de simples notes datées.
 * Mêmes bornes que les contraintes SQL de `site_logs` et `site_snags` (texte 1–2000, difficultés ≤ 1000, effectif 0–5000, date ≥ 2000).
 */
import { z } from 'zod';

export const WEATHERS = ['sun', 'cloud', 'rain', 'storm'] as const;
export type Weather = (typeof WEATHERS)[number];
export const WEATHER_LABEL: Record<Weather, string> = { sun: 'Soleil', cloud: 'Nuageux', rain: 'Pluie', storm: 'Orage' };

export const SNAG_STATUSES = ['open', 'resolved'] as const;
export type SnagStatus = (typeof SNAG_STATUSES)[number];
export const SNAG_STATUS_LABEL: Record<SnagStatus, string> = { open: 'À reprendre', resolved: 'Levée' };

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const validDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && s >= '2000-01-01', 'Date invalide');

export const siteLogSchema = z.object({
  log_on: validDate,
  weather: z.preprocess(emptyToNull, z.enum(WEATHERS, { error: 'Météo invalide' }).nullable()).default(null),
  workers: z.preprocess(
    emptyToNull,
    z.coerce.number({ error: 'Effectif invalide (chiffres uniquement)' }).int('Un nombre entier de personnes').min(0, 'Effectif ≥ 0').max(5000, 'Effectif trop élevé').nullable(),
  ).default(null),
  summary: z.string().trim().min(1, 'Décrivez les travaux du jour').max(2000, 'Au plus 2000 caractères'),
  issues: z.preprocess(emptyToNull, z.string().trim().max(1000, 'Au plus 1000 caractères').nullable()).default(null),
});
export type SiteLogInput = z.infer<typeof siteLogSchema>;

export const siteSnagSchema = z.object({
  title: z.string().trim().min(1, 'Décrivez la réserve').max(200, 'Au plus 200 caractères'),
  location: z.preprocess(emptyToNull, z.string().trim().max(120, 'Au plus 120 caractères').nullable()).default(null),
  detail: z.preprocess(emptyToNull, z.string().trim().max(1000, 'Au plus 1000 caractères').nullable()).default(null),
  raised_on: validDate,
});
export type SiteSnagInput = z.infer<typeof siteSnagSchema>;

/** Les plus récentes d'abord : date du jour décroissante, puis heure de création. */
export function sortLogs<T extends { log_on: string; created_at: string }>(logs: readonly T[]): T[] {
  return [...logs].sort((a, b) => (a.log_on === b.log_on ? b.created_at.localeCompare(a.created_at) : b.log_on.localeCompare(a.log_on)));
}

/** À reprendre d'abord (la plus ancienne en tête : c'est elle qui attend le plus), puis les levées (la plus récemment levée en tête). */
export function sortSnags<T extends { status: SnagStatus; raised_on: string; resolved_on: string | null; created_at: string }>(snags: readonly T[]): T[] {
  return [...snags].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
    if (a.status === 'open') return a.raised_on === b.raised_on ? a.created_at.localeCompare(b.created_at) : a.raised_on.localeCompare(b.raised_on);
    const ra = a.resolved_on ?? '';
    const rb = b.resolved_on ?? '';
    return ra === rb ? b.created_at.localeCompare(a.created_at) : rb.localeCompare(ra);
  });
}

export function snagCounts(snags: readonly { status: SnagStatus }[]): { open: number; resolved: number } {
  let open = 0;
  for (const s of snags) if (s.status === 'open') open++;
  return { open, resolved: snags.length - open };
}

/** Nombre de jours entre deux dates AAAA-MM-JJ (b − a), en jours civils (indépendant du fuseau et de l'heure d'été). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Texte à envoyer au client pour faire le point : entrées récentes + réserves ouvertes. Pas de montant, aucune donnée de contact. */
export function siteReportText(p: { project: string; company: string; today: string; logs: readonly { log_on: string; summary: string; issues: string | null }[]; openSnags: readonly { title: string; location: string | null }[] }): string {
  const fmt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const lines = [`Point sur le chantier « ${p.project} » au ${fmt(p.today)} — ${p.company}`];
  const recent = sortLogs(p.logs.map((l, i) => ({ ...l, created_at: String(i).padStart(6, '0') }))).slice(0, 3);
  if (recent.length > 0) {
    lines.push('', 'Derniers travaux :');
    for (const l of recent) lines.push(`• ${fmt(l.log_on)} : ${l.summary.replace(/\s+/g, ' ').slice(0, 200)}`);
  }
  if (p.openSnags.length > 0) {
    lines.push('', `Réserves à reprendre (${p.openSnags.length}) :`);
    for (const s of p.openSnags.slice(0, 8)) lines.push(`• ${s.title}${s.location ? ` (${s.location})` : ''}`);
    if (p.openSnags.length > 8) lines.push(`• … et ${p.openSnags.length - 8} autre${p.openSnags.length - 8 > 1 ? 's' : ''}`);
  }
  return lines.join('\n');
}
