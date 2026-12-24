/**
 * Document imprimable d'un devis : un modèle de données unique (`PrintDoc`), construit côté serveur à partir des
 * lignes lues en base, et rendu par l'un des modèles d'impression (`apps/web/src/components/print/*`).
 *
 * Les montants viennent de la base (totaux calculés par le serveur) : aucun modèle ne recalcule un total.
 * Seuls les totaux de ligne (quantité × prix) sont dérivés ici, avec la même arithmétique en centimes que le reste.
 */
import type { QuoteStatus } from '../domain';
import { formatDate, formatMoney } from '../money';
import { computeBreakdown, parseBreakdown, type ComponentKind } from '../pricing';
import { lineAmount } from '../project';
import { orderLines } from '../quote-lines';
import { buildLotGroups, resolveNumbering, type NumberingStyle } from '../sections';
import { computeLineAmounts } from '../totals';
import { DOC_LABELS, type DocLabels, type DocLang } from '../translation/labels';
import { translateUnit } from '../translation/units';
import type { TranslationContent } from '../translation/pipeline';
import { amountInWords } from './amount-words';

/* ───────────── Modèles d'impression ───────────── */
export const PRINT_TEMPLATES = [
  { id: 'classique', name: 'Classique', description: 'Sobre et lisible : en-tête sur deux colonnes, tableau net.' },
  { id: 'moderne', name: 'Moderne', description: 'Bandeau de couleur, lignes alternées, total mis en valeur.' },
  { id: 'minimal', name: 'Minimal', description: 'Épuré : fins traits, beaucoup d’air, sans aplat de couleur.' },
  { id: 'elegant', name: 'Élégant', description: 'Cadre fin, capitales espacées, empattements : style cabinet.' },
  { id: 'compact', name: 'Compact', description: 'Dense, pour les devis de 30 lignes et plus (moins de pages).' },
  { id: 'bordereau', name: 'Bordereau BTP', description: 'Quadrillage complet, lots numérotés avec total par lot : devis quantitatif de chantier.' },
  { id: 'cadres', name: 'Cadres', description: 'Blocs encadrés (numéro, client, objet) et cadre « bon pour acceptation ».' },
  { id: 'bandes', name: 'Bandes', description: 'Grand bandeau de couleur, lots en bandes pleines, barre de total.' },
] as const;
export type PrintTemplateId = (typeof PRINT_TEMPLATES)[number]['id'];
export const DEFAULT_PRINT_TEMPLATE: PrintTemplateId = 'classique';
export const DEFAULT_ACCENT = '#1e3a8a';

export const isPrintTemplate = (v: unknown): v is PrintTemplateId => PRINT_TEMPLATES.some((t) => t.id === v);
/** Nom inconnu (ancienne valeur, modèle retiré) → modèle par défaut : l'impression ne casse jamais. */
export const resolvePrintTemplate = (v: unknown): PrintTemplateId => (isPrintTemplate(v) ? v : DEFAULT_PRINT_TEMPLATE);

/* ───────────── Couleur d'accent ───────────── */
const HEX = /^#[0-9a-fA-F]{6}$/;
/** Valeur sûre pour un attribut `style` : #rrggbb en minuscules, sinon la couleur par défaut (jamais de texte libre dans le CSS). */
export const normalizeAccent = (v: unknown): string => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : DEFAULT_ACCENT);

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
/** Texte lisible sur la couleur d'accent : blanc ou presque noir, selon le meilleur contraste (un accent jaune reste lisible). */
export function readableOn(hex: string): '#ffffff' | '#0f172a' {
  const l = luminance(normalizeAccent(hex));
  // #0f172a a une luminance relative ≈ 0,0085 : contraste = (L + 0,05) / (0,0085 + 0,05)
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0585 ? '#ffffff' : '#0f172a';
}
/** Version très claire de la couleur (fond de lignes alternées, de bandeaux) : `amount` = part de couleur, 0-1. */
export function tint(hex: string, amount: number): string {
  const h = normalizeAccent(hex);
  const mix = (i: number) => Math.round(255 - (255 - parseInt(h.slice(i, i + 2), 16)) * Math.min(1, Math.max(0, amount)));
  return `rgb(${mix(1)} ${mix(3)} ${mix(5)})`;
}

/* ───────────── Logo ───────────── */
/** Même règle que la contrainte SQL de `company_profiles.logo` : PNG/JPEG/WebP en data-URL, jamais de SVG. */
export const LOGO_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const LOGO_MAX_CHARS = 262_144;
export const LOGO_MAX_EDGE = 480; // côté maximal en pixels après réduction dans le navigateur
export const isSafeLogo = (v: unknown): v is string => typeof v === 'string' && v.length <= LOGO_MAX_CHARS && LOGO_DATA_URL.test(v);

/* ───────────── Document ───────────── */
export interface PrintCompany {
  name: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  taxId: string | null;
  registrationNo: string | null;
  paymentInfo: string | null;
  footerText: string | null;
  logo: string | null;
}
export interface PrintClient {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxId: string | null;
}
export interface PrintBreakdown {
  components: Array<{ kind: ComponentKind; label: string; unit: string; qty: number; cost: number; amount: number }>;
  direct: number;
  fgPct: number;
  overhead: number;
  marginPct: number;
  margin: number;
  unitPrice: number;
}
export interface PrintLine {
  n: number;
  /** Numéro imprimé selon le style choisi (« 3 », « 1.2 », « II.1 », « 201 ») ; vide si « sans numéro ». */
  no: string;
  label: string;
  /** Article ou main d'œuvre (affichée dans sa propre section, après les articles). */
  kind: 'article' | 'labor';
  /** Main d'œuvre en % des articles (null = montant fixe ou article). */
  pct: number | null;
  /** Fourni par le client : pas de prix ni de montant imprimés. */
  clientSupplied: boolean;
  qty: number;
  unit: string;
  unitPrice: number;
  total: number;
  breakdown: PrintBreakdown | null;
}
/** Un lot imprimé : titre, numéro, lignes et sous-total (somme des lignes affichées). */
export interface PrintGroup {
  /** null = lignes sans lot (placées après les lots). */
  title: string | null;
  code: string;
  lines: PrintLine[];
  subtotal: number;
}
export interface PrintOptions {
  template: PrintTemplateId;
  accent: string;
  onAccent: '#ffffff' | '#0f172a';
  showSignature: boolean;
  showWords: boolean;
  showBreakdown: boolean;
}
export interface PrintDoc {
  lang: DocLang;
  L: DocLabels;
  company: PrintCompany;
  client: PrintClient | null;
  quote: {
    number: string;
    title: string;
    status: QuoteStatus;
    issuedOn: string | null;
    validUntil: string | null;
    currency: string;
    notes: string | null;
  };
  lines: PrintLine[];
  /** Lots dans l'ordre d'impression ; `null` quand le devis n'a aucun lot (alors, articles puis main d'œuvre). */
  groups: PrintGroup[] | null;
  numbering: NumberingStyle;
  /** `proforma` : le titre devient « Facture pro forma » et `notice` porte la mention « sans valeur de facture ». `amendment` : « Avenant », montants signés. */
  kind: 'quote' | 'proforma' | 'amendment';
  notice: string | null;
  /** Sous-totaux des deux sections ; `hasLabor` : la main d'œuvre est présentée à part. */
  sections: { hasLabor: boolean; articles: number; labor: number };
  totals: { subtotal: number; discountPct: number; discount: number; tvaRate: number; tax: number; total: number };
  amountWords: string;
  options: PrintOptions;
}

/** Formatage selon la langue et la devise du document (les modèles n'appellent jamais Intl eux-mêmes). */
export function makeFormat(doc: Pick<PrintDoc, 'L' | 'lang' | 'quote'>) {
  const { L, lang, quote } = doc;
  return {
    money: (n: number) => formatMoney(n, quote.currency, L.locale),
    date: (s: string | null) => formatDate(s, L.locale),
    pct: (n: number) => (lang === 'en' ? `${n}%` : `${n} %`),
    qty: (n: number) => n.toLocaleString(L.locale, { maximumFractionDigits: 3 }),
  };
}

/* ───────────── Construction depuis les lignes de la base ───────────── */
export interface PrintProfileInput {
  legal_name: string | null;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  tax_id: string | null;
  registration_no: string | null;
  payment_info: string | null;
  footer_text: string | null;
  logo: string | null;
  accent: string;
  template: string;
  show_signature: boolean;
  show_amount_words: boolean;
  show_breakdown: boolean;
}
export interface PrintSource {
  lang: DocLang;
  /** Absent = devis. Pro forma : `quote.number` est le numéro PF-… et `reference` celui du devis d'origine. */
  kind?: 'quote' | 'proforma' | 'amendment';
  reference?: string | null;
  /** Mention imprimée sous le document (avenant : rappel du nouveau montant du marché) ; prime sur celle de la pro forma. */
  notice?: string | null;
  tenantName: string;
  profile: PrintProfileInput | null;
  client: { name: string; address: string | null; phone: string | null; email: string | null; tax_id: string | null } | null;
  quote: {
    number: string;
    title: string;
    status: QuoteStatus;
    numbering?: string | null;
    issued_on: string | null;
    valid_until: string | null;
    currency: string;
    notes: string | null;
    subtotal: number | string;
    discount_pct: number | string;
    discount_amount: number | string;
    tva_rate: number | string;
    tax_amount: number | string;
    total: number | string;
  };
  items: Array<{ id: string; label: string; unit: string; qty: number | string; unit_price: number | string; breakdown: unknown; kind?: 'article' | 'labor'; pct?: number | string | null; position?: number; section_id?: string | null; client_supplied?: boolean | null; /** Avenant : −1 = moins-value (prix et montant imprimés en négatif ; le calcul des lignes reste sur des valeurs positives). */ sign?: 1 | -1 }>;
  /** Lots du devis (titres non traduits : ce sont les mots de l'artisan). */
  sections?: Array<{ id: string; title: string; position: number }>;
  /** Traduction relue ou non : appliquée si fournie (titre, conditions, désignations). Les montants ne changent jamais. */
  translation: TranslationContent | null;
  /** Remplacements ponctuels (barre d'outils de l'aperçu) : priment sur le profil de l'entreprise. */
  override?: Partial<{ template: PrintTemplateId; signature: boolean; words: boolean; breakdown: boolean }>;
}

const lowerFirst = (t: string) => (t ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const clean = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

export function buildPrintDoc(src: PrintSource): PrintDoc {
  const { lang, profile, quote } = src;
  const isProforma = src.kind === 'proforma';
  const isAmendment = src.kind === 'amendment';
  const L = isProforma
    ? { ...DOC_LABELS[lang], quote: DOC_LABELS[lang].proforma, amountWordsLead: DOC_LABELS[lang].proformaWordsLead }
    : isAmendment
      ? { ...DOC_LABELS[lang], quote: DOC_LABELS[lang].amendment, amountWordsLead: DOC_LABELS[lang].amendmentWordsLead }
      : DOC_LABELS[lang];
  const tr = src.translation;
  const trItems = new Map((tr?.items ?? []).map((i) => [i.id, i]));

  const accent = normalizeAccent(profile?.accent);
  // Articles d'abord, puis main d'œuvre (chacun dans l'ordre du devis) ; le montant d'une main d'œuvre en % vient du même calcul que la base.
  // Avec des lots : lot par lot (ordre des lots, puis des lignes), sous-total par lot.
  const ordered = orderLines(src.items.map((it, i) => ({ ...it, position: it.position ?? i })));
  const toInput = (it: (typeof ordered)[number]) => ({ qty: Number(it.qty), unit_price: Number(it.unit_price), kind: it.kind, pct: it.pct == null ? null : Number(it.pct), client_supplied: it.client_supplied ?? false });
  const amounts = computeLineAmounts(ordered.map(toInput));
  const numbering = resolveNumbering(quote.numbering);
  const lotGroups = buildLotGroups(
    src.sections ?? [],
    ordered.map((it) => ({ id: it.id, position: it.position, section_id: it.section_id ?? null, ...toInput(it) })),
    numbering,
  );
  const byId = new Map(ordered.map((it) => [it.id, it]));
  let counter = 0;
  const toPrintLine = (id: string, no: string, total: number): PrintLine => {
    const it = byId.get(id)!;
    const qty = Number(it.qty);
    const unitPrice = Number(it.unit_price);
    const t = trItems.get(it.id);
    const supplied = it.kind !== 'labor' && !!it.client_supplied;
    const sgn = isAmendment && it.sign === -1 ? -1 : 1;
    const bd = supplied ? null : parseBreakdown(it.breakdown);
    let breakdown: PrintBreakdown | null = null;
    if (bd && bd.components.length > 0) {
      const r = computeBreakdown(bd);
      breakdown = {
        components: bd.components.map((c) => ({ ...c, amount: lineAmount(c.qty, c.cost) })),
        direct: r.direct,
        fgPct: bd.fg_pct,
        overhead: r.overhead,
        marginPct: bd.margin_pct,
        margin: r.margin,
        unitPrice: r.unitPrice,
      };
    }
    counter += 1;
    return {
      n: counter,
      no,
      label: lang === 'en' && t?.label?.trim() ? t.label : it.label,
      kind: it.kind === 'labor' ? 'labor' : 'article',
      pct: it.kind === 'labor' && it.pct != null ? Number(it.pct) : null,
      clientSupplied: supplied,
      qty,
      unit: lang === 'en' ? translateUnit(it.unit) : it.unit,
      unitPrice: unitPrice * sgn,
      total: total * sgn,
      breakdown,
    };
  };
  const printGroups: PrintGroup[] = lotGroups.map((g) => ({
    title: g.section ? g.section.title.trim() : null,
    code: g.code,
    lines: g.lines.map((x) => toPrintLine(x.line.id, x.no, x.amount)),
    subtotal: g.subtotal,
  }));
  const hasLots = (src.sections ?? []).length > 0;
  const lines: PrintLine[] = printGroups.flatMap((g) => g.lines);

  const total = Number(quote.total);
  return {
    lang,
    L,
    company: {
      name: clean(profile?.legal_name) ?? src.tenantName,
      tagline: clean(profile?.tagline),
      address: clean(profile?.address),
      phone: clean(profile?.phone),
      email: clean(profile?.email),
      website: clean(profile?.website),
      taxId: clean(profile?.tax_id),
      registrationNo: clean(profile?.registration_no),
      paymentInfo: clean(profile?.payment_info),
      footerText: clean(profile?.footer_text),
      logo: isSafeLogo(profile?.logo) ? profile!.logo : null,
    },
    client: src.client ? { name: src.client.name, address: src.client.address, phone: src.client.phone, email: src.client.email, taxId: src.client.tax_id } : null,
    quote: {
      number: quote.number,
      title: tr?.title?.trim() || quote.title,
      status: quote.status,
      issuedOn: quote.issued_on,
      validUntil: quote.valid_until,
      currency: quote.currency,
      notes: tr ? tr.notes?.trim() || quote.notes : quote.notes,
    },
    lines,
    groups: hasLots ? printGroups : null,
    numbering,
    kind: isProforma ? 'proforma' : isAmendment ? 'amendment' : 'quote',
    notice: src.notice !== undefined ? src.notice : isProforma ? `${DOC_LABELS[lang].proformaNotice}${src.reference ? ` ${DOC_LABELS[lang].quoteRef} ${src.reference}.` : ''}` : null,
    sections: { hasLabor: lines.some((l) => l.kind === 'labor'), articles: amounts.articles, labor: amounts.labor },
    totals: {
      subtotal: Number(quote.subtotal),
      discountPct: Number(quote.discount_pct),
      discount: Number(quote.discount_amount),
      tvaRate: Number(quote.tva_rate),
      tax: Number(quote.tax_amount),
      total,
    },
    // Un avenant peut être négatif : « Moins … » devant le montant de la valeur absolue
    amountWords: total < 0 && isAmendment ? `${DOC_LABELS[lang].minus} ${lowerFirst(amountInWords(-total, quote.currency, lang))}`.trim() : amountInWords(total, quote.currency, lang),
    options: {
      template: src.override?.template ?? resolvePrintTemplate(profile?.template),
      accent,
      onAccent: readableOn(accent),
      showSignature: src.override?.signature ?? profile?.show_signature ?? true,
      showWords: src.override?.words ?? profile?.show_amount_words ?? true,
      showBreakdown: src.override?.breakdown ?? profile?.show_breakdown ?? false,
    },
  };
}
