/**
 * Modèle NEUTRE d'un PDF à envoyer (WhatsApp, e-mail) : devis, pro forma, avenant, facture.
 *
 * Le PDF est dessiné dans le navigateur à partir de ce modèle (`apps/web/src/lib/pdf/render-pdf.ts`), avec une mise en page unique
 * et sobre (logo et couleur de l'entreprise) : ce n'est pas l'un des modèles d'impression. Tout ce qui est calculé ici vient des
 * mêmes `PrintDoc` / `InvoiceDoc` que l'impression : aucun montant n'est recalculé. L'annexe « détail des prix » (coûts, marge)
 * n'est JAMAIS reprise : un fichier qui part chez un tiers ne doit pas pouvoir la montrer.
 */
import { makeFormat, type PrintDoc } from './model';
import { invoiceFormat, type InvoiceDoc } from './invoice';

export type PdfAlign = 'left' | 'right';
export interface PdfColumn {
  title: string;
  align: PdfAlign;
  /** Largeur relative (la somme n'a pas besoin de valoir 100). */
  weight: number;
}
export type PdfRow =
  | { kind: 'group'; text: string }
  | { kind: 'line'; cells: string[] }
  | { kind: 'subtotal'; label: string; value: string };

export interface PdfSpec {
  /** Nom de fichier sûr, avec l'extension. */
  filename: string;
  /** Titre du document (« DEVIS », « FACTURE », « AVENANT »…). */
  title: string;
  number: string;
  accent: string;
  onAccent: '#ffffff' | '#0f172a';
  /** Adresse de l'image du logo (servie par l'application) ; `null` = pas de logo. Posée par l'appelant. */
  logoUrl: string | null;
  company: { name: string; tagline: string | null; lines: string[] };
  /** Lignes à droite de l'en-tête (dates). */
  meta: string[];
  parties: Array<{ heading: string; lines: string[] }>;
  columns: PdfColumn[];
  rows: PdfRow[];
  totals: Array<{ label: string; value: string; strong?: boolean }>;
  /** Blocs de texte sous les totaux (montant en lettres, conditions, règlement, mention…). */
  blocks: Array<{ heading: string | null; text: string }>;
  /** Cadre « bon pour accord » (devis, pro forma, avenant). */
  signature: string | null;
  footer: string | null;
  pageLabel: string;
}

/* ───────────── Texte compatible avec la police standard d'un PDF (WinAnsi) ───────────── */
// Caractères hors Latin-1 présents dans WinAnsi (0x80-0x9F de Windows-1252)
const WIN_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const SPACES = /[\u00a0\u2000-\u200b\u202f\u205f\u3000]/g;

/**
 * Rend un texte affichable avec les polices standard d'un PDF (Helvetica, jeu WinAnsi) : une lettre hors jeu ferait échouer
 * toute la génération. Les espaces insécables (montants français) deviennent des espaces, « − » devient « - », le reste hors jeu « ? ».
 */
export function toWinAnsi(input: string): string {
  let out = '';
  for (const ch of input.replace(SPACES, ' ').replace(/\u2212/g, '-').replace(/\u2192/g, '->')) {
    const c = ch.codePointAt(0)!;
    if (ch === '\n' || ch === '\t') out += ch === '\t' ? ' ' : ch;
    else if (c < 0x20 || c === 0x7f) out += '';
    else if (c <= 0xff || WIN_EXTRA.has(ch)) out += ch;
    else out += '?';
  }
  return out;
}

/** Nom de fichier : lettres, chiffres, tiret et point ; jamais de séparateur de dossier. */
export function pdfFilename(prefix: string, number: string): string {
  const clean = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const n = clean(number);
  return `${clean(prefix) || 'Document'}${n ? `-${n}` : ''}.pdf`;
}

const compact = (xs: Array<string | null | undefined | false>): string[] => xs.filter((x): x is string => !!x && x.trim() !== '');

function companyOf(doc: PrintDoc): PdfSpec['company'] {
  const c = doc.company;
  const ids = compact([c.taxId ? `${doc.L.taxIdShort} : ${c.taxId}` : null, c.registrationNo ? `${doc.L.registration} : ${c.registrationNo}` : null]);
  const contacts = compact([c.phone, c.email, c.website]);
  return { name: c.name, tagline: c.tagline, lines: compact([c.address, contacts.join(' · '), ids.join(' · ')]) };
}

function clientLines(doc: PrintDoc): string[] {
  const c = doc.client;
  if (!c) return ['—'];
  return compact([c.name, c.address, c.phone, c.email, c.taxId ? `${doc.L.taxId} : ${c.taxId}` : null]);
}

/** Devis, facture pro forma ou avenant (tous issus de `buildPrintDoc`). */
export function printDocToPdfSpec(doc: PrintDoc, logoUrl: string | null = null): PdfSpec {
  const f = makeFormat(doc);
  const { L } = doc;
  const prefix = doc.kind === 'proforma' ? 'Pro-forma' : doc.kind === 'amendment' ? 'Avenant' : doc.lang === 'en' ? 'Quote' : 'Devis';

  const rows: PdfRow[] = [];
  const line = (l: PrintDoc['lines'][number]): PdfRow => ({
    kind: 'line',
    cells: [
      l.no,
      l.label,
      l.pct != null ? `${f.qty(l.pct)} %` : f.qty(l.qty),
      l.pct != null ? L.ofArticles : l.unit,
      l.pct != null || l.clientSupplied ? '—' : f.money(l.unitPrice),
      l.clientSupplied ? L.clientSupplied : f.money(l.total),
    ],
  });
  if (doc.groups) {
    for (const g of doc.groups) {
      const title = g.title ?? L.otherLines;
      rows.push({ kind: 'group', text: `${g.code ? `${g.code}  ` : ''}${title}` });
      for (const l of g.lines) rows.push(line(l));
      rows.push({ kind: 'subtotal', label: `${L.lotTotal} ${g.code ? `${g.code} · ` : ''}${title}`, value: f.money(g.subtotal) });
    }
  } else {
    const articles = doc.lines.filter((l) => l.kind !== 'labor');
    const labor = doc.lines.filter((l) => l.kind === 'labor');
    for (const l of articles) rows.push(line(l));
    if (doc.sections.hasLabor && articles.length > 0) rows.push({ kind: 'subtotal', label: L.articlesSubtotal, value: f.money(doc.sections.articles) });
    if (doc.sections.hasLabor) rows.push({ kind: 'group', text: L.laborTitle });
    for (const l of labor) rows.push(line(l));
    if (doc.sections.hasLabor) rows.push({ kind: 'subtotal', label: L.laborSubtotal, value: f.money(doc.sections.labor) });
  }

  const t = doc.totals;
  const totals: PdfSpec['totals'] = [{ label: L.subtotal, value: f.money(t.subtotal) }];
  if (t.discount > 0) totals.push({ label: `${L.discount} (${f.pct(t.discountPct)})`, value: `- ${f.money(t.discount)}` });
  totals.push({ label: `${L.vat} (${f.pct(t.tvaRate)})`, value: f.money(t.tax) });
  totals.push({ label: L.totalInclVat, value: f.money(t.total), strong: true });

  const blocks: PdfSpec['blocks'] = [];
  if (doc.options.showWords && doc.amountWords) blocks.push({ heading: null, text: `${L.amountWordsLead} : ${doc.amountWords}.` });
  if (doc.quote.notes) blocks.push({ heading: L.terms, text: doc.quote.notes });
  if (doc.company.paymentInfo) blocks.push({ heading: L.payment, text: doc.company.paymentInfo });
  if (doc.notice) blocks.push({ heading: null, text: doc.notice });

  return {
    filename: pdfFilename(prefix, doc.quote.number),
    title: L.quote.toUpperCase(),
    number: doc.quote.number,
    accent: doc.options.accent,
    onAccent: doc.options.onAccent,
    logoUrl: doc.company.logo ? logoUrl : null,
    company: companyOf(doc),
    meta: compact([`${L.issuedOn} ${f.date(doc.quote.issuedOn)}`, doc.quote.validUntil ? `${L.validUntil} ${f.date(doc.quote.validUntil)}` : null]),
    parties: [
      { heading: L.client, lines: clientLines(doc) },
      { heading: L.subject, lines: [doc.quote.title] },
    ],
    columns: [
      { title: L.lineNo, align: 'left', weight: 6 },
      { title: L.description, align: 'left', weight: 42 },
      { title: L.qty, align: 'right', weight: 10 },
      { title: L.unit, align: 'left', weight: 9 },
      { title: L.unitPrice, align: 'right', weight: 16 },
      { title: L.total, align: 'right', weight: 17 },
    ],
    rows,
    totals,
    blocks,
    signature: doc.options.showSignature ? L.approval : null,
    footer: doc.company.footerText,
    pageLabel: L.page,
  };
}

/** Facture émise : l'identité (entreprise, client, couleur) vient de `doc`, les montants de `inv`. */
export function invoiceToPdfSpec(doc: PrintDoc, inv: InvoiceDoc, logoUrl: string | null = null): PdfSpec {
  const f = invoiceFormat(inv.currency);
  const blocks: PdfSpec['blocks'] = [];
  if (doc.options.showWords && inv.amountWords) blocks.push({ heading: null, text: `Arrêtée la présente facture à la somme de : ${inv.amountWords}.` });
  if (inv.payments.length > 0) blocks.push({ heading: 'Paiements reçus', text: inv.payments.map((p) => `${f.date(p.date)} · ${p.method} · ${f.money(p.amount)}`).join('\n') });
  blocks.push({
    heading: 'Situation du devis',
    text: [
      `Montant du devis (TTC) : ${f.money(inv.situation.quoteTotal)}`,
      ...inv.situation.rows.map((r) => `${r.number} · ${r.label}${r.current ? ' (cette facture)' : ''} : ${f.money(r.total)}`),
      `Reste à facturer : ${f.money(inv.situation.toInvoice)}`,
    ].join('\n'),
  });
  if (inv.notes) blocks.push({ heading: 'Notes', text: inv.notes });
  if (doc.company.paymentInfo) blocks.push({ heading: doc.L.payment, text: doc.company.paymentInfo });

  const totals: PdfSpec['totals'] = [
    { label: 'Total HT', value: f.money(inv.net) },
    { label: `TVA (${inv.tvaRate.toLocaleString('fr-FR')} %)`, value: f.money(inv.tax) },
    { label: 'Total TTC', value: f.money(inv.total), strong: true },
  ];
  if (inv.paid > 0) {
    totals.push({ label: 'Déjà réglé', value: `- ${f.money(inv.paid)}` });
    totals.push({ label: 'Reste à payer', value: f.money(inv.remaining) });
  }

  return {
    filename: pdfFilename('Facture', inv.number),
    title: 'FACTURE',
    number: inv.number,
    accent: doc.options.accent,
    onAccent: doc.options.onAccent,
    logoUrl: doc.company.logo ? logoUrl : null,
    company: companyOf(doc),
    meta: compact([`Émise le ${f.date(inv.issuedOn)}`, inv.dueOn ? `Échéance le ${f.date(inv.dueOn)}` : null, inv.state === 'paid' ? 'ACQUITTÉE' : null]),
    parties: [
      { heading: 'Facturé à', lines: clientLines(doc) },
      { heading: 'Référence', lines: [`Devis ${doc.quote.number}`, doc.quote.title] },
    ],
    columns: [
      { title: 'Désignation', align: 'left', weight: 78 },
      { title: 'Montant HT', align: 'right', weight: 22 },
    ],
    rows: [{ kind: 'line', cells: [`${inv.label}\n${inv.basis} · Devis ${doc.quote.number} : ${doc.quote.title}`, f.money(inv.net)] }],
    totals,
    blocks,
    signature: null,
    footer: doc.company.footerText,
    pageLabel: 'Page',
  };
}
