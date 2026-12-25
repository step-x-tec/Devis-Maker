import type { PDFFont, PDFImage, PDFPage } from 'pdf-lib';
import { toWinAnsi, type PdfSpec } from '@devispro/core';

/**
 * Dessine un PDF A4 à partir du modèle neutre `PdfSpec` (cœur). Chargé À LA DEMANDE (import dynamique depuis `share-pdf.ts`) :
 * la bibliothèque `pdf-lib` n'alourdit aucune page tant qu'on n'a pas demandé un PDF. Polices standard du PDF (aucun fichier à télécharger).
 */
const W = 595.28;
const H = 841.89;
const M = 40;
const BOTTOM = 56; // réserve pour le pied de page et la pagination
const GRAY = [0.36, 0.4, 0.45] as const;
const LINE = [0.85, 0.87, 0.9] as const;

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Découpe un texte en lignes qui tiennent dans `max` points (retours à la ligne conservés, mots trop longs coupés). */
function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const out: string[] = [];
  for (const para of toWinAnsi(text).split('\n')) {
    let line = '';
    for (const word of para.split(/ +/)) {
      let w = word;
      while (font.widthOfTextAtSize(w, size) > max && w.length > 1) {
        let n = w.length - 1;
        while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > max) n--;
        if (line) { out.push(line); line = ''; }
        out.push(w.slice(0, n));
        w = w.slice(n);
      }
      const next = line ? `${line} ${w}` : w;
      if (line && font.widthOfTextAtSize(next, size) > max) { out.push(line); line = w; } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** Image du logo ; WebP (non géré par pdf-lib) est converti en PNG via un canevas. Tout échec = pas de logo (le document reste valide). */
async function loadLogo(pdf: import('pdf-lib').PDFDocument, url: string): Promise<PDFImage | null> {
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    let bytes = new Uint8Array(await res.arrayBuffer());
    if (type.includes('png')) return await pdf.embedPng(bytes);
    if (type.includes('jpeg') || type.includes('jpg')) return await pdf.embedJpg(bytes);
    const bmp = await createImageBitmap(new Blob([bytes], { type }));
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0);
    const png: Blob = await new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error('png'))), 'image/png'));
    bytes = new Uint8Array(await png.arrayBuffer());
    return await pdf.embedPng(bytes);
  } catch {
    return null;
  }
}

export async function renderPdf(spec: PdfSpec): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.setTitle(toWinAnsi(`${spec.title} ${spec.number}`));
  pdf.setProducer('Édifaro');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const accent = rgb(...hex(spec.accent));
  const onAccent = rgb(...hex(spec.onAccent));
  const gray = rgb(...GRAY);
  const rule = rgb(...LINE);
  const ink = rgb(0.06, 0.09, 0.16);

  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;
  const text = (s: string, x: number, yy: number, size: number, f = font, color = ink, align: 'left' | 'right' = 'left') => {
    const t = toWinAnsi(s);
    page.drawText(t, { x: align === 'right' ? x - f.widthOfTextAtSize(t, size) : x, y: yy, size, font: f, color });
  };
  const newPage = () => {
    page = pdf.addPage([W, H]);
    y = H - M;
  };
  const need = (h: number) => {
    if (y - h < BOTTOM) { newPage(); return true; }
    return false;
  };

  /* ── En-tête ── */
  const logo = spec.logoUrl ? await loadLogo(pdf, spec.logoUrl) : null;
  let leftX = M;
  if (logo) {
    const s = Math.min(130 / logo.width, 56 / logo.height, 1);
    page.drawImage(logo, { x: M, y: y - logo.height * s, width: logo.width * s, height: logo.height * s });
    leftX = M + logo.width * s + 12;
  }
  const rightX = W - M;
  const leftMax = rightX - 190 - leftX;
  let ly = y - 14;
  for (const l of wrap(spec.company.name, bold, 15, leftMax)) { text(l, leftX, ly, 15, bold); ly -= 18; }
  if (spec.company.tagline) for (const l of wrap(spec.company.tagline, font, 9, leftMax)) { text(l, leftX, ly, 9, font, gray); ly -= 11; }
  for (const line of spec.company.lines) for (const l of wrap(line, font, 8.5, leftMax)) { text(l, leftX, ly, 8.5, font, gray); ly -= 10.5; }
  let ry = y - 22;
  text(spec.title, rightX, ry, 21, bold, accent, 'right');
  ry -= 16;
  text(spec.number, rightX, ry, 10, bold, ink, 'right');
  for (const m of spec.meta) { ry -= 12; text(m, rightX, ry, 9, font, gray, 'right'); }
  y = Math.min(ly, ry) - 10;
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 2, color: accent });
  y -= 22;

  /* ── Parties ── */
  const colW = (W - 2 * M - 24) / 2;
  const blocks = spec.parties.map((p) => ({ p, lines: p.lines.flatMap((l, i) => wrap(l, i === 0 ? bold : font, 9.5, colW).map((t) => ({ t, first: i === 0 }))) }));
  const partyH = 14 + Math.max(...blocks.map((b) => b.lines.length)) * 12;
  need(partyH);
  blocks.forEach((b, i) => {
    const x = M + i * (colW + 24);
    text(b.p.heading.toUpperCase(), x, y, 7.5, bold, gray);
    b.lines.forEach((l, k) => text(l.t, x, y - 14 - k * 12, 9.5, l.first ? bold : font));
  });
  y -= partyH + 14;

  /* ── Tableau ── */
  const total = spec.columns.reduce((s, c) => s + c.weight, 0);
  const inner = W - 2 * M - 8; // 4 pt de marge à l'intérieur de chaque bord
  const widths = spec.columns.map((c) => (c.weight / total) * inner);
  const xs = widths.map((_, i) => M + 4 + widths.slice(0, i).reduce((s, w) => s + w, 0));
  const cellX = (i: number) => (spec.columns[i]!.align === 'right' ? xs[i]! + widths[i]! - 4 : xs[i]! + 2);
  const drawHead = () => {
    page.drawRectangle({ x: M, y: y - 18, width: W - 2 * M, height: 20, color: accent });
    spec.columns.forEach((c, i) => text(c.title, cellX(i), y - 11, 8.5, bold, onAccent, c.align));
    y -= 22;
  };
  need(60);
  drawHead();
  for (const row of spec.rows) {
    if (row.kind === 'group') {
      if (need(34)) drawHead();
      y -= 8;
      text(row.text, M + 6, y - 8, 9, bold, accent);
      y -= 16;
    } else if (row.kind === 'subtotal') {
      if (need(20)) drawHead();
      text(row.label, xs[spec.columns.length - 1]! - 8, y - 11, 8.5, font, gray, 'right');
      text(row.value, cellX(spec.columns.length - 1), y - 11, 9, bold, ink, 'right');
      y -= 18;
    } else {
      const cells = row.cells.map((c, i) => wrap(c, i === 1 || spec.columns.length === 2 ? font : font, 9, widths[i]! - 6));
      const h = Math.max(...cells.map((c) => c.length)) * 11 + 8;
      if (need(h)) drawHead();
      cells.forEach((ls, i) => ls.forEach((l, k) => text(l, cellX(i), y - 11 - k * 11, 9, k === 0 && spec.columns.length === 2 && i === 0 ? bold : font, ink, spec.columns[i]!.align)));
      y -= h;
      page.drawLine({ start: { x: M, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.5, color: rule });
    }
  }
  y -= 14;

  /* ── Totaux ── */
  const tw = 230;
  need(spec.totals.length * 16 + 12);
  for (const t of spec.totals) {
    if (t.strong) {
      page.drawLine({ start: { x: W - M - tw, y: y + 11 }, end: { x: W - M, y: y + 11 }, thickness: 1.5, color: accent });
      text(t.label, W - M - tw, y - 2, 11, bold, accent);
      text(t.value, W - M, y - 2, 11, bold, accent, 'right');
      y -= 20;
    } else {
      text(t.label, W - M - tw, y, 9.5);
      text(t.value, W - M, y, 9.5, font, ink, 'right');
      y -= 15;
    }
  }
  y -= 6;

  /* ── Blocs de texte ── */
  for (const b of spec.blocks) {
    const ls = wrap(b.text, font, 9, W - 2 * M);
    const h = ls.length * 11.5 + (b.heading ? 14 : 0) + 8;
    need(Math.min(h, 90));
    if (b.heading) { text(b.heading.toUpperCase(), M, y, 7.5, bold, gray); y -= 13; }
    for (const l of ls) { if (need(14)) { /* suite sur la page suivante */ } text(l, M, y, 9); y -= 11.5; }
    y -= 8;
  }

  /* ── Signature ── */
  if (spec.signature) {
    need(96);
    y -= 10;
    page.drawRectangle({ x: W - M - 240, y: y - 70, width: 240, height: 70, borderColor: rule, borderWidth: 1 });
    text(spec.signature, W - M - 232, y - 13, 8, font, gray);
    y -= 80;
  }

  /* ── Pied de page et pagination ── */
  const pages = pdf.getPages();
  const foot = spec.footer ? wrap(spec.footer, font, 7.5, W - 2 * M).slice(0, 3) : [];
  pages.forEach((p, i) => {
    page = p;
    if (i === pages.length - 1) foot.forEach((l, k) => text(l, W / 2 - font.widthOfTextAtSize(toWinAnsi(l), 7.5) / 2, 38 - k * 9, 7.5, font, gray));
    const label = `${spec.pageLabel} ${i + 1}/${pages.length}`;
    text(label, W - M, 22, 7.5, font, gray, 'right');
  });

  return pdf.save();
}
