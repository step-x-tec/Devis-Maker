/**
 * Facture de situation : on facture ce qui est EXÉCUTÉ (avancement du chantier), pas un pourcentage choisi au hasard.
 *
 *   travaux exécutés cumulés TTC = valeur réalisée HT (remise comprise) + TVA du devis
 *   − retenue de garantie (en % des travaux exécutés, retenue jusqu'à la réception)
 *   = montant dû cumulé
 *   − déjà facturé (acomptes et situations précédentes, non annulés)
 *   = montant de CETTE situation (TTC)
 *
 * La situation est créée comme une tranche « montant fixe » : la base reste l'autorité des totaux, des numéros et du plafond
 * (`private.invoices_guard`, `invoice_exceeds_quote`) ; ce module ne fait que PROPOSER le montant et rédiger le détail imprimé
 * (champ « note » de la facture, figé à l'émission). La retenue est libérée par le SOLDE, qui facture tout le reste.
 * Arithmétique en centimes (entiers), arrondi « moitié vers le haut », comme le reste de la facturation.
 */
import { formatMoney } from './money';

const cents = (n: number): bigint => BigInt(Math.round(n * 100));
const money = (c: bigint): number => Number(c) / 100;
const divRound = (n: bigint, d: bigint): bigint => (n * 2n + d) / (d * 2n); // valeurs positives uniquement

/** Une retenue de garantie dépasse rarement 10 % ; au-delà de 30 %, c'est presque sûrement une faute de frappe. */
export const MAX_RETENTION_PCT = 30;

export interface SituationInput {
  /** Valeur des travaux réalisés HT, remise du devis comprise (`summarizeProject(...).earnedHT`). */
  earnedHT: number;
  /** Avancement global 0–100 (`summarizeProject(...).progressPct`), pour l'affichage. */
  progressPct: number;
  tvaRate: number;
  quoteTotal: number;
  /** Retenue de garantie en % des travaux exécutés (0 = aucune). */
  retentionPct: number;
  /** Déjà facturé TTC : factures non annulées, hors solde prévu (qui flotte). */
  billed: number;
  /** Numéro de cette situation (1, 2, 3…). */
  number: number;
  currency: string;
}

export interface Situation {
  /** Travaux exécutés cumulés TTC (jamais au-dessus du devis). */
  worked: number;
  retention: number;
  /** Montant dû cumulé = travaux exécutés − retenue. */
  dueToDate: number;
  billed: number;
  /** Montant TTC de cette situation = dû cumulé − déjà facturé. */
  amount: number;
  label: string;
  notes: string;
}

export type SituationResult = { ok: true; situation: Situation } | { ok: false; reason: 'no_progress' | 'nothing_new' | 'invalid_retention' };

/** Intitulé reconnaissable : le numéro suivant et la retenue précédente en sont déduits. */
const LABEL_RE = /^Situation n° (\d{1,4})\b/;
const RETENTION_RE = /Retenue de garantie ([\d]+(?:,\d{1,2})?) %/;

const pctText = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

export function computeSituation(i: SituationInput): SituationResult {
  if (!Number.isFinite(i.retentionPct) || i.retentionPct < 0 || i.retentionPct > MAX_RETENTION_PCT || Math.abs(i.retentionPct * 100 - Math.round(i.retentionPct * 100)) > 1e-6) {
    return { ok: false, reason: 'invalid_retention' };
  }
  const earned = cents(i.earnedHT);
  if (earned <= 0n) return { ok: false, reason: 'no_progress' };

  const quote = cents(i.quoteTotal);
  const tax = divRound(earned * cents(i.tvaRate), 10000n);
  let worked = earned + tax;
  if (worked > quote) worked = quote; // un arrondi de TVA ne doit jamais faire dépasser le devis

  const retention = divRound(worked * cents(i.retentionPct), 10000n);
  const dueToDate = worked - retention;
  const billed = cents(i.billed);
  const amount = dueToDate - billed;
  if (amount <= 0n) return { ok: false, reason: 'nothing_new' };

  const c = i.currency;
  const lines = [
    `Situation n° ${i.number} — travaux exécutés à ce jour`,
    `Avancement global : ${pctText(i.progressPct)} %`,
    `Travaux exécutés (TTC) : ${formatMoney(money(worked), c)}`,
  ];
  if (retention > 0n) lines.push(`Retenue de garantie ${pctText(i.retentionPct).replace(/\s/g, '')} % : − ${formatMoney(money(retention), c)}`);
  lines.push(`Montant dû à ce jour : ${formatMoney(money(dueToDate), c)}`);
  if (billed > 0n) lines.push(`Déjà facturé : − ${formatMoney(money(billed), c)}`);
  lines.push(`À payer pour cette situation : ${formatMoney(money(amount), c)}`);

  return {
    ok: true,
    situation: {
      worked: money(worked),
      retention: money(retention),
      dueToDate: money(dueToDate),
      billed: money(billed),
      amount: money(amount),
      label: `Situation n° ${i.number} — ${pctText(i.progressPct)} % exécuté`,
      notes: lines.join('\n'),
    },
  };
}

export const SITUATION_REASON: Record<Extract<SituationResult, { ok: false }>['reason'], string> = {
  no_progress: "Aucun travail n'est encore marqué comme exécuté : renseignez l'avancement du chantier.",
  nothing_new: "Rien de nouveau à facturer : l'avancement est déjà couvert par les factures et acomptes existants.",
  invalid_retention: 'La retenue de garantie doit être comprise entre 0 et 30 %, avec deux décimales au plus.',
};

interface InvoiceText {
  label: string;
  notes: string | null;
}

/** Numéro de la prochaine situation : au-dessus de toutes les précédentes, annulées comprises (un numéro ne se réutilise pas). */
export function nextSituationNumber(invoices: readonly InvoiceText[]): number {
  let max = 0;
  for (const inv of invoices) {
    const m = LABEL_RE.exec(inv.label);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

/** Retenue de garantie de la dernière situation (par numéro) : proposée par défaut pour que le taux reste le même d'une situation à l'autre. */
export function lastRetentionPct(invoices: readonly InvoiceText[]): number {
  let bestNumber = 0;
  let pct = 0;
  for (const inv of invoices) {
    const m = LABEL_RE.exec(inv.label);
    if (!m) continue;
    const n = Number(m[1]);
    if (n < bestNumber) continue;
    bestNumber = n;
    const r = inv.notes ? RETENTION_RE.exec(inv.notes) : null;
    pct = r ? Number(r[1]!.replace(',', '.')) : 0;
  }
  return pct;
}
