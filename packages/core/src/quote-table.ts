/**
 * Import / export des lignes d'un devis sous forme de tableau (Excel, Google Sheets, CSV) — sans bibliothèque :
 *  - IMPORT : on colle les cellules copiées depuis Excel (séparées par des tabulations) ou on charge un fichier CSV (`;` `,` ou tabulation).
 *    Les colonnes sont reconnues par leur titre (Désignation, Unité, Quantité, Prix unitaire…) ; sans titres, l'ordre
 *    Désignation · Unité · Quantité · Prix unitaire est supposé (4 colonnes ou plus).
 *  - EXPORT : un CSV que Excel ouvre directement (séparateur `;`, virgule décimale). Une cellule qui commencerait par = + - @ est
 *    neutralisée (apostrophe) : sinon Excel l'exécuterait comme une formule (« injection CSV »).
 * Pure : aucune lecture de fichier ici, juste du texte.
 */

export const MAX_IMPORT_CHARS = 400_000;
export const MAX_IMPORT_LINES = 500;

export interface ImportedLine {
  /** Numéro de ligne dans le texte collé (1 = première ligne), pour les messages. */
  row: number;
  label: string;
  unit: string;
  qty: number;
  unit_price: number;
}
export interface ImportIssue {
  row: number;
  message: string;
}
export interface ImportResult {
  lines: ImportedLine[];
  issues: ImportIssue[];
  /** Lignes de titre (désignation seule, sans quantité ni prix) ignorées. */
  skippedTitles: number;
  /** Erreur globale : rien n'est importable (texte vide, colonnes non reconnues…). */
  error: string | null;
}

const strip = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9% ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Découpe un texte CSV/TSV en cellules, guillemets compris (une cellule peut contenir le séparateur ou un retour à la ligne). */
export function splitTable(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^\ufeff/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

/** Séparateur le plus probable d'après la première ligne non vide, guillemets ignorés : tabulation (collage Excel), puis `;`, puis `,`. */
export function detectDelimiter(text: string): string {
  const first = text.replace(/^\ufeff/, '').split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const outside = first.replace(/"[^"]*"/g, '');
  for (const d of ['\t', ';', ',']) if (outside.includes(d)) return d;
  return '\t';
}

/**
 * Nombre saisi à la française ou à l'anglaise : « 1 250,5 », « 1.250,50 », « 1,250.50 », « 1250.5 », « 15 000 FCFA ».
 * Un séparateur seul est une virgule/un point décimal (« 1,5 » = 1,5 ; « 1.250 » = 1,25) : l'aperçu montre la valeur retenue.
 * `null` : pas un nombre ; vide → `undefined`.
 */
export function parseNumberCell(raw: string): number | null | undefined {
  let s = raw.replace(/[\u00a0\u202f\u2009]/g, ' ').trim();
  if (s === '') return undefined;
  s = s.replace(/\s*(fcfa|xof|xaf|cfa|f cfa|eur|€|\$|usd|ghs|ngn|gnf)\.?$/i, '').replace(/\s/g, '');
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? '.' : ',';
    const thousands = dec === '.' ? ',' : '.';
    normalized = s.split(thousands).join('').replace(dec, '.');
  } else if (lastComma >= 0) {
    normalized = (s.match(/,/g) ?? []).length > 1 ? s.split(',').join('') : s.replace(',', '.');
  } else {
    normalized = (s.match(/\./g) ?? []).length > 1 ? s.split('.').join('') : s;
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

type Column = 'label' | 'unit' | 'qty' | 'price';
const HEADERS: Array<[Column, RegExp]> = [
  ['label', /^(designation|designations|libelle|description|article|articles|intitule|ouvrage|poste|travaux|prestation)$/],
  ['unit', /^(unite|unites|u|un|unit)$/],
  ['qty', /^(quantite|quantites|qte|qt|quant|nb|nombre|quantity|qty)$/],
  ['price', /^(prix unitaire|prix unit|pu|p u|prix|prix ht|pu ht|prix unitaire ht|unit price|price)$/],
];

function columnOf(header: string): Column | null {
  const h = strip(header);
  for (const [col, re] of HEADERS) if (re.test(h)) return col;
  return null;
}

/** Colonnes d'après la première ligne ; `null` si elle ne ressemble pas à une ligne de titres (désignation + une autre colonne connue). */
function mapHeader(first: string[]): Partial<Record<Column, number>> | null {
  const map: Partial<Record<Column, number>> = {};
  first.forEach((h, i) => {
    const c = columnOf(h);
    if (c && map[c] === undefined) map[c] = i;
  });
  return map.label !== undefined && Object.keys(map).length >= 2 ? map : null;
}

const DEFAULT_MAP: Record<Column, number> = { label: 0, unit: 1, qty: 2, price: 3 };

export function importQuoteTable(text: string): ImportResult {
  const empty = (error: string): ImportResult => ({ lines: [], issues: [], skippedTitles: 0, error });
  if (text.trim() === '') return empty('Collez des cellules depuis Excel ou chargez un fichier CSV.');
  if (text.length > MAX_IMPORT_CHARS) return empty('Fichier trop volumineux. Importez-le en plusieurs fois.');

  const rows = splitTable(text, detectDelimiter(text));
  const header = mapHeader(rows[0] ?? []);
  let map: Partial<Record<Column, number>>;
  let start: number;
  if (header) {
    map = header;
    start = 1;
  } else {
    const width = Math.max(...rows.map((r) => r.length));
    if (width < 4) return empty('Colonnes non reconnues : ajoutez une ligne de titres (Désignation, Unité, Quantité, Prix unitaire) ou utilisez ces 4 colonnes dans cet ordre.');
    map = DEFAULT_MAP;
    start = 0;
  }
  const cell = (r: string[], c: Column): string => (map[c] === undefined ? '' : (r[map[c]!] ?? '').trim());

  const lines: ImportedLine[] = [];
  const issues: ImportIssue[] = [];
  let skippedTitles = 0;
  for (let i = start; i < rows.length; i++) {
    const r = rows[i]!;
    const row = i + 1;
    if (r.every((c) => c.trim() === '')) continue;
    const label = cell(r, 'label').replace(/\s+/g, ' ');
    const qty = parseNumberCell(cell(r, 'qty'));
    const price = parseNumberCell(cell(r, 'price'));
    const unit = cell(r, 'unit');

    if (label === '') {
      issues.push({ row, message: 'Désignation vide : ligne ignorée.' });
      continue;
    }
    if (qty === undefined && price === undefined) {
      skippedTitles++; // titre de lot / de chapitre : on ne crée pas de ligne à 0
      continue;
    }
    if (qty === null || price === null) {
      issues.push({ row, message: `« ${label.slice(0, 40)} » : quantité ou prix illisible, ligne ignorée.` });
      continue;
    }
    if (unit === '%') {
      issues.push({ row, message: `« ${label.slice(0, 40)} » : main d'œuvre en pourcentage, à ajouter depuis le bloc Main d'œuvre.` });
      continue;
    }
    const q = qty ?? 1;
    const p = price ?? 0;
    if (q < 0 || p < 0) {
      issues.push({ row, message: `« ${label.slice(0, 40)} » : valeur négative, ligne ignorée.` });
      continue;
    }
    if (label.length > 300 || unit.length > 20 || q > 999_999_999 || p > 99_999_999_999) {
      issues.push({ row, message: `« ${label.slice(0, 40)} » : valeur trop longue ou trop grande, ligne ignorée.` });
      continue;
    }
    if (price === undefined) issues.push({ row, message: `« ${label.slice(0, 40)} » : prix absent, mis à 0 (à compléter).` });
    if (lines.length >= MAX_IMPORT_LINES) {
      issues.push({ row, message: `Limite de ${MAX_IMPORT_LINES} lignes par import atteinte : les suivantes sont ignorées.` });
      break;
    }
    lines.push({ row, label, unit: unit || 'u', qty: q, unit_price: p });
  }
  if (lines.length === 0) return { lines, issues, skippedTitles, error: 'Aucune ligne importable. Vérifiez les colonnes et les nombres.' };
  return { lines, issues, skippedTitles, error: null };
}

// ---------------------------------------------------------------------------------------------------------------------

export interface ExportLine {
  lot: string | null;
  label: string;
  unit: string;
  qty: number;
  /** Null : main d'œuvre en % (pas de prix unitaire). */
  unit_price: number | null;
  amount: number;
  note: string | null;
}

/** Cellule sûre : guillemets si besoin, et une formule potentielle (= + - @ en tête) est rendue inerte. */
export function csvCell(value: string): string {
  let v = value.replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(v)) v = `'${v}`;
  return /[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

const numText = (n: number): string => String(Math.round(n * 1000) / 1000).replace('.', ',');
const moneyText = (n: number): string => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');

export function exportQuoteCsv(lines: readonly ExportLine[]): string {
  const head = ['Lot', 'Désignation', 'Unité', 'Quantité', 'Prix unitaire', 'Montant HT', 'Remarque'];
  const body = lines.map((l) => [l.lot ?? '', l.label, l.unit, numText(l.qty), l.unit_price === null ? '' : moneyText(l.unit_price), moneyText(l.amount), l.note ?? '']);
  return [head, ...body].map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
