/**
 * Montant en toutes lettres (« Arrêté le présent devis à la somme de … »), usage courant sur les devis
 * en Afrique francophone. Français « standard » (soixante-dix, quatre-vingt-dix) et anglais britannique.
 * Fonction pure ; renvoie '' hors bornes (négatif, NaN, ≥ 10¹²) : le document n'affiche alors pas la ligne.
 *
 * Règles françaises appliquées : « cent » et « vingt » prennent un -s seulement s'ils terminent le nombre
 * (deux cents, mais deux cent un ; quatre-vingts, mais quatre-vingt-un) et jamais devant « mille »
 * (deux cent mille) ; « et » devant un/onze (vingt et un, soixante et onze) mais pas pour 81, 91 ;
 * « mille » invariable ; « million(s) » et « milliard(s) » s'accordent.
 */
import type { DocLang } from '../translation/labels';

const FR_UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const FR_TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

function frBelow100(n: number, plural: boolean): string {
  if (n < 20) return FR_UNITS[n]!;
  if (n < 70) {
    const t = Math.floor(n / 10);
    const u = n % 10;
    return FR_TENS[t]! + (u === 1 ? ' et un' : u ? `-${FR_UNITS[u]}` : '');
  }
  if (n < 80) return n === 71 ? 'soixante et onze' : `soixante-${FR_UNITS[n - 60]}`;
  if (n === 80) return plural ? 'quatre-vingts' : 'quatre-vingt';
  return `quatre-vingt-${FR_UNITS[n - 80]}`; // 81-99 (91 = quatre-vingt-onze, jamais de « et »)
}

function frBelow1000(n: number, plural: boolean): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h === 0) return frBelow100(r, plural);
  const hundreds = h === 1 ? 'cent' : `${FR_UNITS[h]} cent${r === 0 && plural ? 's' : ''}`;
  return r === 0 ? hundreds : `${hundreds} ${frBelow100(r, plural)}`;
}

function fr(n: number): string {
  if (n === 0) return 'zéro';
  const parts: string[] = [];
  const milliards = Math.floor(n / 1e9);
  const millions = Math.floor((n % 1e9) / 1e6);
  const milliers = Math.floor((n % 1e6) / 1e3);
  const rest = n % 1e3;
  if (milliards) parts.push(`${frBelow1000(milliards, true)} milliard${milliards > 1 ? 's' : ''}`);
  if (millions) parts.push(`${frBelow1000(millions, true)} million${millions > 1 ? 's' : ''}`);
  if (milliers) parts.push(milliers === 1 ? 'mille' : `${frBelow1000(milliers, false)} mille`);
  if (rest) parts.push(frBelow1000(rest, true));
  return parts.join(' ');
}

const EN_UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function enBelow100(n: number): string {
  if (n < 20) return EN_UNITS[n]!;
  const u = n % 10;
  return EN_TENS[Math.floor(n / 10)]! + (u ? `-${EN_UNITS[u]}` : '');
}
function enBelow1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h === 0) return enBelow100(r);
  return `${EN_UNITS[h]} hundred${r ? ` and ${enBelow100(r)}` : ''}`;
}
function en(n: number): string {
  if (n === 0) return 'zero';
  const groups: Array<[number, string]> = [
    [Math.floor(n / 1e9), 'billion'],
    [Math.floor((n % 1e9) / 1e6), 'million'],
    [Math.floor((n % 1e6) / 1e3), 'thousand'],
    [n % 1e3, ''],
  ];
  const parts: string[] = [];
  groups.forEach(([g, name], i) => {
    if (!g) return;
    // « one thousand and fifty » : « and » devant le dernier groupe s'il est inférieur à 100 et précédé d'un autre
    const and = i === 3 && g < 100 && parts.length > 0 ? 'and ' : '';
    parts.push(`${and}${enBelow1000(g)}${name ? ` ${name}` : ''}`);
  });
  return parts.join(' ');
}

const CURRENCY_FR: Record<string, [string, string]> = {
  XOF: ['franc CFA', 'francs CFA'],
  XAF: ['franc CFA', 'francs CFA'],
  EUR: ['euro', 'euros'],
  USD: ['dollar US', 'dollars US'],
};
const CURRENCY_EN: Record<string, [string, string]> = {
  XOF: ['CFA franc', 'CFA francs'],
  XAF: ['CFA franc', 'CFA francs'],
  EUR: ['euro', 'euros'],
  USD: ['US dollar', 'US dollars'],
};
const NO_DECIMALS = new Set(['XOF', 'XAF']);

/** « Deux millions trois cent mille francs CFA » (première lettre en capitale). '' si le montant est hors bornes. */
export function amountInWords(amount: number, currency: string, lang: DocLang): string {
  if (!Number.isFinite(amount) || amount < 0) return '';
  const cents = Math.round(amount * 100);
  const whole = NO_DECIMALS.has(currency) ? Math.round(amount) : Math.floor(cents / 100);
  const minor = NO_DECIMALS.has(currency) ? 0 : cents % 100;
  if (whole >= 1e12) return '';
  const names = (lang === 'en' ? CURRENCY_EN : CURRENCY_FR)[currency];
  // Français : pluriel à partir de 2 (zéro franc, un franc) ; anglais : pluriel sauf pour exactement 1 (zero francs)
  const plural = lang === 'en' ? whole !== 1 : whole > 1;
  const unit = names ? (plural ? names[1] : names[0]) : currency;
  // Français : « un million DE francs », « deux millions D'euros » (million/milliard sont des noms) ; pas pour « un million deux cent mille francs »
  const link = lang === 'fr' && whole > 0 && whole % 1e6 === 0 ? (/^[aeiouyhéèêàâîïôûù]/i.test(unit) ? " d'" : ' de ') : ' ';
  let text = `${lang === 'en' ? en(whole) : fr(whole)}${link}${unit}`;
  if (minor > 0) text += lang === 'en' ? ` and ${minor} cent${minor === 1 ? '' : 's'}` : ` et ${minor} centime${minor > 1 ? 's' : ''}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
