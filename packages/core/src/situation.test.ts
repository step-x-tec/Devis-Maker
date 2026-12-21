import { describe, expect, it } from 'vitest';
import { computeSituation, lastRetentionPct, nextSituationNumber, type SituationInput } from './situation';

// Devis : HT 1 000 000, TVA 18 % → TTC 1 180 000
const base: SituationInput = { earnedHT: 450_000, progressPct: 45, tvaRate: 18, quoteTotal: 1_180_000, retentionPct: 0, billed: 0, number: 1, currency: 'XOF' };
const ok = (i: Partial<SituationInput>) => {
  const r = computeSituation({ ...base, ...i });
  if (!r.ok) throw new Error(`attendu ok, obtenu ${r.reason}`);
  return r.situation;
};

describe('computeSituation', () => {
  it('première situation sans retenue ni acompte : TTC des travaux exécutés', () => {
    const s = ok({});
    expect(s.worked).toBe(531_000); // 450 000 + TVA 18 %
    expect(s.retention).toBe(0);
    expect(s.amount).toBe(531_000);
    expect(s.label).toBe('Situation n° 1 — 45 % exécuté');
  });

  it('un acompte déjà facturé est déduit de la situation', () => {
    const s = ok({ billed: 354_000 }); // acompte 30 %
    expect(s.amount).toBe(177_000);
    expect(s.notes).toContain('Déjà facturé');
  });

  it('retenue de garantie : retenue sur les travaux exécutés, déduite du dû', () => {
    const s = ok({ retentionPct: 5 });
    expect(s.retention).toBe(26_550); // 5 % de 531 000
    expect(s.dueToDate).toBe(504_450);
    expect(s.amount).toBe(504_450);
    expect(s.notes).toContain('Retenue de garantie 5 %');
  });

  it('deux situations de suite : la deuxième ne refacture pas la première', () => {
    const first = ok({ retentionPct: 5 }); // 504 450
    const second = ok({ earnedHT: 800_000, progressPct: 80, retentionPct: 5, billed: first.amount, number: 2 });
    // travaux 800 000 + 18 % = 944 000 ; retenue 47 200 ; dû 896 800 ; moins 504 450
    expect(second.worked).toBe(944_000);
    expect(second.dueToDate).toBe(896_800);
    expect(second.amount).toBe(392_350);
    expect(first.amount + second.amount).toBe(second.dueToDate);
  });

  it('à 100 % avec retenue, la situation laisse la retenue pour le solde', () => {
    const s = ok({ earnedHT: 1_000_000, progressPct: 100, retentionPct: 10 });
    expect(s.worked).toBe(1_180_000);
    expect(s.retention).toBe(118_000);
    expect(s.amount).toBe(1_062_000); // le solde facturera les 118 000 restants
  });

  it('ne dépasse jamais le devis (arrondi de TVA)', () => {
    // 333 333,33 HT × 1,18 = 393 333,33… ; devis arrondi plus bas d'un centime
    const s = ok({ earnedHT: 333_333.33, quoteTotal: 393_333.32, tvaRate: 18, progressPct: 100 });
    expect(s.worked).toBe(393_333.32);
  });

  it('refuse proprement : rien d’exécuté, rien de nouveau, retenue invalide', () => {
    expect(computeSituation({ ...base, earnedHT: 0 })).toEqual({ ok: false, reason: 'no_progress' });
    expect(computeSituation({ ...base, billed: 531_000 })).toEqual({ ok: false, reason: 'nothing_new' });
    expect(computeSituation({ ...base, billed: 900_000 })).toEqual({ ok: false, reason: 'nothing_new' });
    expect(computeSituation({ ...base, retentionPct: -1 })).toEqual({ ok: false, reason: 'invalid_retention' });
    expect(computeSituation({ ...base, retentionPct: 31 })).toEqual({ ok: false, reason: 'invalid_retention' });
    expect(computeSituation({ ...base, retentionPct: 2.555 })).toEqual({ ok: false, reason: 'invalid_retention' });
    expect(computeSituation({ ...base, retentionPct: Number.NaN })).toEqual({ ok: false, reason: 'invalid_retention' });
  });

  it('le libellé et la note tiennent dans les limites de la base (120 et 1000 caractères)', () => {
    const s = ok({ retentionPct: 7.5, billed: 12_345.67, progressPct: 12.34 });
    expect(s.label.length).toBeLessThanOrEqual(120);
    expect(s.notes.length).toBeLessThanOrEqual(1000);
    expect(s.notes.split('\n')[0]).toBe('Situation n° 1 — travaux exécutés à ce jour');
  });
});

describe('numéro et retenue de la situation précédente', () => {
  const inv = (label: string, notes: string | null = null) => ({ label, notes });
  it('le numéro suivant dépasse tous les précédents, annulés compris', () => {
    expect(nextSituationNumber([])).toBe(1);
    expect(nextSituationNumber([inv('Acompte à la commande')])).toBe(1);
    expect(nextSituationNumber([inv('Situation n° 1 — 20 % exécuté'), inv('Situation n° 3 — 60 % exécuté')])).toBe(4);
  });
  it('reprend la retenue de la dernière situation, 0 s’il n’y en a pas', () => {
    expect(lastRetentionPct([])).toBe(0);
    expect(lastRetentionPct([inv('Situation n° 1 — x', 'Retenue de garantie 5 % : − 100')])).toBe(5);
    expect(
      lastRetentionPct([
        inv('Situation n° 2 — x', 'Retenue de garantie 7,5 % : − 100'),
        inv('Situation n° 1 — x', 'Retenue de garantie 5 % : − 50'),
      ]),
    ).toBe(7.5);
    expect(lastRetentionPct([inv('Situation n° 1 — x', 'Montant dû à ce jour : 10')])).toBe(0);
  });
});
