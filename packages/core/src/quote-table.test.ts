import { describe, expect, it } from 'vitest';
import { csvCell, detectDelimiter, exportQuoteCsv, importQuoteTable, parseNumberCell, splitTable } from './quote-table';

describe('parseNumberCell', () => {
  it('lit les écritures françaises et anglaises', () => {
    expect(parseNumberCell('1 250,5')).toBe(1250.5);
    expect(parseNumberCell('1 250,50')).toBe(1250.5); // espace insécable
    expect(parseNumberCell('1.250,50')).toBe(1250.5);
    expect(parseNumberCell('1,250.50')).toBe(1250.5);
    expect(parseNumberCell('1250.5')).toBe(1250.5);
    expect(parseNumberCell('12,5')).toBe(12.5);
    expect(parseNumberCell('1,250,000')).toBe(1250000);
    expect(parseNumberCell('15 000 FCFA')).toBe(15000);
    expect(parseNumberCell('15000 F CFA')).toBe(15000);
    expect(parseNumberCell('-3')).toBe(-3);
  });
  it('distingue vide, illisible et nombre', () => {
    expect(parseNumberCell('')).toBeUndefined();
    expect(parseNumberCell('   ')).toBeUndefined();
    expect(parseNumberCell('abc')).toBeNull();
    expect(parseNumberCell('12 m²')).toBeNull();
    expect(parseNumberCell('.')).toBeNull();
    expect(parseNumberCell('=SUM(A1)')).toBeNull();
  });
});

describe('splitTable / detectDelimiter', () => {
  it('respecte les guillemets, les séparateurs et retours à la ligne dans une cellule', () => {
    expect(splitTable('a;"b;c";"d ""x"" e"\r\n1;2;3', ';')).toEqual([
      ['a', 'b;c', 'd "x" e'],
      ['1', '2', '3'],
    ]);
    expect(splitTable('"a\nb";c', ';')).toEqual([['a\nb', 'c']]);
  });
  it('choisit tabulation, puis point-virgule, puis virgule, guillemets ignorés', () => {
    expect(detectDelimiter('Désignation\tU\tQté')).toBe('\t');
    expect(detectDelimiter('Désignation;U;Qté')).toBe(';');
    expect(detectDelimiter('Désignation,U,Qté')).toBe(',');
    expect(detectDelimiter('"Béton, dosé";U;Qté')).toBe(';');
  });
});

describe('importQuoteTable', () => {
  it('collage Excel avec titres (tabulations, virgule décimale)', () => {
    const r = importQuoteTable('Désignation\tUnité\tQuantité\tPrix unitaire\tMontant\nBéton dosé à 350\tm3\t12,5\t95 000\t1 187 500\nParpaing de 15\tu\t800\t450\t360 000');
    expect(r.error).toBeNull();
    expect(r.lines).toEqual([
      { row: 2, label: 'Béton dosé à 350', unit: 'm3', qty: 12.5, unit_price: 95000 },
      { row: 3, label: 'Parpaing de 15', unit: 'u', qty: 800, unit_price: 450 },
    ]);
  });

  it('colonnes dans un autre ordre, reconnues par leur titre', () => {
    const r = importQuoteTable('PU;Qté;Libellé\n1500;2;Peinture');
    expect(r.lines).toEqual([{ row: 2, label: 'Peinture', unit: 'u', qty: 2, unit_price: 1500 }]);
  });

  it('sans titres : 4 colonnes dans l’ordre désignation, unité, quantité, prix', () => {
    const r = importQuoteTable('Fer HA10;barre;40;6500\nCiment CPJ 35;sac;30;5200');
    expect(r.lines.map((l) => [l.label, l.unit, l.qty, l.unit_price])).toEqual([
      ['Fer HA10', 'barre', 40, 6500],
      ['Ciment CPJ 35', 'sac', 30, 5200],
    ]);
  });

  it('sans titres et moins de 4 colonnes : demande des titres', () => {
    expect(importQuoteTable('Fer;40;6500').error).toMatch(/ligne de titres/);
  });

  it('ignore les titres de lot, signale les lignes illisibles et le prix absent', () => {
    const r = importQuoteTable(
      ['Désignation;Unité;Quantité;Prix unitaire', 'GROS ŒUVRE;;;', 'Fouilles;m3;10;', 'Béton;m3;abc;95000', ';u;1;10', 'Remise;%;5;', 'Négatif;u;-2;10', 'Sable;m3;;8000'].join('\n'),
    );
    expect(r.skippedTitles).toBe(1);
    expect(r.lines.map((l) => [l.label, l.qty, l.unit_price])).toEqual([
      ['Fouilles', 10, 0],
      ['Sable', 1, 8000],
    ]);
    const messages = r.issues.map((i) => i.message).join('|');
    expect(messages).toMatch(/Fouilles.*prix absent/);
    expect(messages).toMatch(/Béton.*illisible/);
    expect(messages).toMatch(/Désignation vide/);
    expect(messages).toMatch(/Remise.*Main d'œuvre/);
    expect(messages).toMatch(/Négatif.*négative/);
  });

  it('erreurs globales : vide, trop gros, rien d’importable', () => {
    expect(importQuoteTable('  ').error).toMatch(/Collez/);
    expect(importQuoteTable('x'.repeat(400_001)).error).toMatch(/volumineux/);
    expect(importQuoteTable('Désignation;Quantité\nTitre;').error).toMatch(/Aucune ligne/);
  });

  it('plafonne à 500 lignes par import', () => {
    const text = 'Désignation;Quantité;Prix\n' + Array.from({ length: 600 }, (_, i) => `L${i};1;10`).join('\n');
    const r = importQuoteTable(text);
    expect(r.lines).toHaveLength(500);
    expect(r.issues.some((i) => /Limite de 500/.test(i.message))).toBe(true);
  });

  it('un export se réimporte tel quel', () => {
    const csv = exportQuoteCsv([
      { lot: 'Gros œuvre', label: 'Béton "B25"; dosé', unit: 'm3', qty: 12.5, unit_price: 95000, amount: 1187500, note: null },
      { lot: null, label: 'Carrelage', unit: 'm²', qty: 40, unit_price: 12000.5, amount: 480020, note: null },
    ]);
    const r = importQuoteTable(csv);
    expect(r.error).toBeNull();
    expect(r.lines.map((l) => [l.label, l.unit, l.qty, l.unit_price])).toEqual([
      ['Béton "B25"; dosé', 'm3', 12.5, 95000],
      ['Carrelage', 'm²', 40, 12000.5],
    ]);
  });
});

describe('export CSV', () => {
  it('neutralise les formules et protège les séparateurs', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
    expect(csvCell('+33612345678')).toBe("'+33612345678");
    expect(csvCell('-10 % remise')).toBe("'-10 % remise");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('dit "oui"')).toBe('"dit ""oui"""');
    expect(csvCell('ligne1\nligne2')).toBe('ligne1 ligne2');
    expect(csvCell('Béton')).toBe('Béton');
  });
  it('écrit l’en-tête, la virgule décimale et la main d’œuvre en %', () => {
    const csv = exportQuoteCsv([
      { lot: null, label: 'Main d’œuvre', unit: '%', qty: 30, unit_price: null, amount: 45000, note: null },
      { lot: null, label: 'Fer', unit: 'kg', qty: 1.5, unit_price: 700, amount: 1050, note: 'Fourni par le client' },
    ]);
    expect(csv).toBe('Lot;Désignation;Unité;Quantité;Prix unitaire;Montant HT;Remarque\r\n;Main d’œuvre;%;30;;45000,00;\r\n;Fer;kg;1,5;700,00;1050,00;Fourni par le client\r\n');
  });
});
