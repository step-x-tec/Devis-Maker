/**
 * Messages WhatsApp vers un client : devis envoyé, facture envoyée, relance d'impayé.
 *
 * Pur et testé. Aucun lien privé n'est créé : le message est un simple texte que l'utilisateur relit et envoie lui-même
 * (`wa.me`). Le numéro du client vient de sa fiche ; s'il est absent ou illisible, WhatsApp demande à choisir le contact.
 * Aucune donnée ne part vers un serveur d'Édifaro ni vers l'IA.
 */
import { formatMoney } from './money';

/**
 * Indicatif téléphonique par pays (code ISO) et règle du « 0 » de tête.
 * `trunk0 = true` : le 0 de tête est un préfixe national à retirer en appel international (Ghana, Nigeria, France…).
 * `trunk0 = false` : le 0 fait partie du numéro et reste (Côte d'Ivoire et Bénin depuis le passage à 10 chiffres).
 */
const DIAL: Record<string, { code: string; trunk0: boolean }> = {
  TG: { code: '228', trunk0: false },
  BJ: { code: '229', trunk0: false },
  CI: { code: '225', trunk0: false },
  SN: { code: '221', trunk0: false },
  BF: { code: '226', trunk0: false },
  ML: { code: '223', trunk0: false },
  NE: { code: '227', trunk0: false },
  GN: { code: '224', trunk0: false },
  GW: { code: '245', trunk0: false },
  MR: { code: '222', trunk0: false },
  GH: { code: '233', trunk0: true },
  NG: { code: '234', trunk0: true },
  CM: { code: '237', trunk0: false },
  GA: { code: '241', trunk0: false },
  CG: { code: '242', trunk0: false },
  CD: { code: '243', trunk0: true },
  TD: { code: '235', trunk0: false },
  CF: { code: '236', trunk0: false },
  GQ: { code: '240', trunk0: false },
  FR: { code: '33', trunk0: true },
  BE: { code: '32', trunk0: true },
};

/** Longueur d'un numéro national (hors indicatif, hors 0 de préfixe) : 8 à 10 chiffres dans les pays couverts ; hors de 7–10, on ne devine pas. */
const MIN_NATIONAL = 7;
const MAX_NATIONAL = 10;
/** Un numéro international fait au plus 15 chiffres (norme E.164). */
const MAX_DIGITS = 15;

/**
 * Numéro prêt pour `https://wa.me/<numéro>` (chiffres seulement, indicatif compris), ou `null` si le numéro est vide ou
 * trop douteux pour être deviné. « +228 90 12 34 56 », « 00228 90123456 », « 90 12 34 56 » (pays TG) → `22890123456`.
 */
export function whatsappNumber(phone: string | null | undefined, country: string): string | null {
  if (!phone) return null;
  const raw = phone.trim();
  if (raw === '') return null;
  const hasPlus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  if (digits === '') return null;
  const ok = (n: string) => (n.length >= 8 && n.length <= MAX_DIGITS ? n : null);

  if (hasPlus) return ok(digits);
  if (digits.startsWith('00')) return ok(digits.slice(2));

  const dial = DIAL[country.toUpperCase()];
  if (!dial) return null; // pays inconnu : on ne devine pas l'indicatif
  // Déjà écrit avec l'indicatif, sans « + » : seulement si la longueur ne laisse aucun doute
  if (digits.startsWith(dial.code) && digits.length >= dial.code.length + 8) return ok(digits);
  const national = dial.trunk0 && digits.startsWith('0') ? digits.slice(1) : digits;
  if (national.length < MIN_NATIONAL || national.length > MAX_NATIONAL) return null;
  return ok(dial.code + national);
}

/** Lien WhatsApp : conversation directe avec le client si son numéro est lisible, sinon choix du contact dans WhatsApp. */
export function whatsappUrl(number: string | null, text: string): string {
  return `https://wa.me/${number ?? ''}?text=${encodeURIComponent(text)}`;
}

const greeting = (client: string | null | undefined) => (client && client.trim() ? `Bonjour ${client.trim()},` : 'Bonjour,');

/** Devis envoyé : numéro, objet, total TTC, validité. Les conditions de paiement restent dans le document imprimé. */
export function quoteMessage(o: { company: string; client?: string | null; number: string; title: string; total: number; currency: string; validUntil?: string | null }): string {
  const lines = [
    greeting(o.client),
    '',
    `${o.company} vous transmet son devis ${o.number}${o.title.trim() ? ` — ${o.title.trim()}` : ''}.`,
    `Montant total TTC : ${formatMoney(o.total, o.currency)}.`,
  ];
  if (o.validUntil) lines.push(`Devis valable jusqu'au ${o.validUntil}.`);
  lines.push('', 'Je reste à votre disposition pour toute question.', o.company);
  return lines.join('\n');
}

/** Facture émise : numéro, montant, échéance et moyens de paiement de l'entreprise. */
export function invoiceMessage(o: { company: string; client?: string | null; number: string; label: string; total: number; currency: string; dueOn?: string | null; payInfo?: string | null }): string {
  const lines = [
    greeting(o.client),
    '',
    `${o.company} vous transmet sa facture ${o.number}${o.label.trim() ? ` (${o.label.trim()})` : ''}.`,
    `Montant à régler : ${formatMoney(o.total, o.currency)}.`,
  ];
  if (o.dueOn) lines.push(`Échéance : ${o.dueOn}.`);
  if (o.payInfo && o.payInfo.trim()) lines.push('', 'Moyens de paiement :', o.payInfo.trim());
  lines.push('', 'Merci de votre confiance.', o.company);
  return lines.join('\n');
}

/** Relance d'une facture en retard : courtoise, avec le reste dû (pas le total) et le nombre de jours de retard. */
export function reminderMessage(o: { company: string; client?: string | null; number: string; due: number; currency: string; daysLate: number; payInfo?: string | null }): string {
  const late = o.daysLate > 0 ? ` L'échéance est dépassée de ${o.daysLate} jour${o.daysLate > 1 ? 's' : ''}.` : '';
  const lines = [
    greeting(o.client),
    '',
    `Sauf erreur de notre part, la facture ${o.number} reste à régler : ${formatMoney(o.due, o.currency)}.${late}`,
  ];
  if (o.payInfo && o.payInfo.trim()) lines.push('', 'Moyens de paiement :', o.payInfo.trim());
  lines.push('', "Si le règlement est déjà fait, merci de ne pas tenir compte de ce message et de m'envoyer la preuve de paiement.", o.company);
  return lines.join('\n');
}
