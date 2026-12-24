import { describe, expect, it } from 'vitest';
import { clampPct, expenseSchema, lineAmount, projectSchema, summarizeProject, toIsoDate } from './project';
import type { Breakdown } from './pricing';

// Ligne 1 : 10 m³ à 4 000 (sans sous-détail). Ligne 2 : 5 m³ à 90 000 avec sous-détail.
const bd: Breakdown = {
  v: 1,
  fg_pct: 0,
  margin_pct: 0,
  components: [
    { kind: 'material', label: 'Ciment', unit: 'sac', qty: 7, cost: 6000 }, // 42 000
    { kind: 'labor', label: 'Maçon', unit: 'j', qty: 1, cost: 20000 }, // 20 000
  ],
};
const items = [
  { id: 'a', qty: 10, unit_price: 4000 }, // 40 000
  { id: 'b', qty: 5, unit_price: 90000, breakdown: bd }, // 450 000
];

describe('summarizeProject', () => {
  it('chantier vide ou sans avancement : tout à zéro', () => {
    const s = summarizeProject([], [], [], 0);
    expect(s).toMatchObject({ contractHT: 0, earnedHT: 0, progressPct: 0, spent: 0, marginToDate: 0, marginPct: null });
    const t = summarizeProject(items, [], [], 0);
    expect(t.contractHT).toBe(490000);
    expect(t.earnedHT).toBe(0);
    expect(t.progressPct).toBe(0);
    expect(t.remainingHT).toBe(490000);
  });

  it('avancement pondéré par la valeur des lignes', () => {
    const s = summarizeProject(items, [{ item_id: 'a', pct: 100 }, { item_id: 'b', pct: 50 }], [], 0);
    expect(s.earnedHT).toBe(265000); // 40 000 + 225 000
    expect(s.progressPct).toBe(54.08); // 265 000 / 490 000
    expect(s.remainingHT).toBe(225000);
  });

  it('applique la remise du devis au réalisé comme au marché', () => {
    const s = summarizeProject(items, [{ item_id: 'a', pct: 100 }, { item_id: 'b', pct: 100 }], [], 10);
    expect(s.contractHT).toBe(441000);
    expect(s.earnedHT).toBe(441000);
    expect(s.remainingHT).toBe(0);
    expect(s.progressPct).toBe(100);
  });

  it('dépenses par nature et marge à date', () => {
    const s = summarizeProject(
      items,
      [{ item_id: 'b', pct: 50 }],
      [
        { kind: 'material', amount: 110000 },
        { kind: 'labor', amount: 22500.5 },
        { kind: 'labor', amount: 22500 },
      ],
      0,
    );
    expect(s.spent).toBe(155000.5);
    expect(s.spentByKind).toEqual({ material: 110000, labor: 45000.5, equipment: 0, other: 0 });
    expect(s.earnedHT).toBe(225000);
    expect(s.marginToDate).toBe(69999.5);
    expect(s.marginPct).toBe(31.11);
  });

  it('marge négative quand les dépenses dépassent le réalisé', () => {
    const s = summarizeProject(items, [{ item_id: 'a', pct: 100 }], [{ kind: 'other', amount: 50000 }], 0);
    expect(s.marginToDate).toBe(-10000);
    expect(s.marginPct).toBe(-25);
  });

  it('budget et « prévu à ce stade » viennent des sous-détails ; couverture partielle signalée', () => {
    const s = summarizeProject(items, [{ item_id: 'b', pct: 40 }], [], 0);
    expect(s.budgetByKind).toEqual({ material: 210000, labor: 100000, equipment: 0, other: 0 }); // ×5
    expect(s.budgetTotal).toBe(310000);
    expect(s.plannedToDateByKind).toEqual({ material: 84000, labor: 40000, equipment: 0, other: 0 }); // ×40 %
    expect(s.plannedToDate).toBe(124000);
    expect(s.budgetCoveragePct).toBe(91.84); // 450 000 / 490 000
  });

  it('sous-détail invalide ou vide : ignoré, jamais d’exception', () => {
    const s = summarizeProject(
      [
        { id: 'x', qty: 1, unit_price: 100, breakdown: { v: 2 } },
        { id: 'y', qty: 1, unit_price: 100, breakdown: { v: 1, fg_pct: 0, margin_pct: 0, components: [] } },
      ],
      [],
      [],
      0,
    );
    expect(s.budgetTotal).toBe(0);
    expect(s.budgetCoveragePct).toBe(0);
  });

  it('devis à 0 : avancement = moyenne simple des lignes', () => {
    const s = summarizeProject([{ id: 'a', qty: 0, unit_price: 0 }, { id: 'b', qty: 1, unit_price: 0 }], [{ item_id: 'a', pct: 100 }], [], 0);
    expect(s.progressPct).toBe(50);
    expect(s.marginPct).toBeNull();
  });

  it('avancement hors bornes ou NaN : borné, sans casser le calcul', () => {
    const s = summarizeProject(items, [{ item_id: 'a', pct: 250 }, { item_id: 'b', pct: Number.NaN }], [], 0);
    expect(s.earnedHT).toBe(40000);
  });

  it('arrondi au centime, moitié vers le haut, sans dérive flottante', () => {
    // 1,01 × 50 % = 0,505 → 0,51 (moitié vers le haut) ; 0,333 × 100,50 = 33,4665 → 33,47
    const s = summarizeProject([{ id: 'a', qty: 1, unit_price: 1.01 }], [{ item_id: 'a', pct: 50 }], [], 0);
    expect(s.earnedHT).toBe(0.51);
    const t = summarizeProject([{ id: 'a', qty: 0.333, unit_price: 100.5 }], [{ item_id: 'a', pct: 33.33 }], [], 0);
    expect(t.contractHT).toBe(33.47);
    expect(t.earnedHT).toBe(11.16); // 3347 c × 33,33 % = 1115,56 c
  });
});

describe('clampPct / lineAmount', () => {
  it('clampPct', () => {
    expect(clampPct(-5)).toBe(0);
    expect(clampPct(101)).toBe(100);
    expect(clampPct(12.345)).toBe(12.35);
    expect(clampPct(Number.NaN)).toBe(0);
  });
  it('lineAmount : jours × taux', () => {
    expect(lineAmount(3, 22500)).toBe(67500);
    expect(lineAmount(0.5, 22501)).toBe(11250.5);
    expect(lineAmount(-1, 100)).toBe(0);
    expect(lineAmount(Number.NaN, 100)).toBe(0);
  });
});

describe('schémas', () => {
  it('projectSchema : échéance avant démarrage refusée', () => {
    expect(projectSchema.safeParse({ name: 'Villa', started_on: '2026-12-03', due_on: '2026-12-01' }).success).toBe(false);
    const ok = projectSchema.parse({ name: ' Villa ', started_on: '2026-12-03', due_on: '', notes: '' });
    expect(ok).toEqual({ name: 'Villa', started_on: '2026-12-03', due_on: null, notes: null });
    expect(projectSchema.safeParse({ name: '', started_on: '2026-12-03' }).success).toBe(false);
    expect(projectSchema.safeParse({ name: 'x', started_on: '2026-13-45' }).success).toBe(false);
  });
  it('expenseSchema : mêmes bornes que la base', () => {
    const base = { incurred_on: '2026-12-03', kind: 'material', label: 'Ciment', amount: 1000 };
    expect(expenseSchema.parse(base)).toMatchObject({ qty: null, unit: null, supplier: null });
    expect(expenseSchema.safeParse({ ...base, amount: 0 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, amount: -1 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, amount: 1e12 }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, kind: 'magie' }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, label: '  ' }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, incurred_on: '1999-12-31' }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...base, qty: '' }).success).toBe(true);
    // messages en français (jamais ceux de zod en anglais)
    const msg = (v: unknown) => {
      const r = expenseSchema.safeParse(v);
      return r.success ? null : r.error.issues[0]?.message;
    };
    expect(msg({ ...base, amount: Number.NaN })).toBe('Montant invalide (chiffres uniquement)');
    expect(msg({ ...base, amount: 0 })).toBe('Montant > 0');
    expect(msg({ ...base, qty: Number.NaN })).toBe('Quantité invalide (chiffres uniquement)');
    expect(msg({ ...base, qty: -2 })).toBe('Quantité ≥ 0');
  });
});

describe('toIsoDate', () => {
  it('utilise la date LOCALE', () => {
    expect(toIsoDate(new Date(2026, 11, 3, 23, 59))).toBe('2026-12-03');
    expect(toIsoDate(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
  });
});

describe('chantier avec main d\'œuvre isolée', () => {
  it('la main d\'œuvre en % est valorisée comme sur le devis et suit son propre avancement', () => {
    const items = [
      { id: 'a', qty: 1, unit_price: 1000 },
      { id: 'm', qty: 1, unit_price: 0, kind: 'labor' as const, pct: 30 }, // 300
      { id: 'f', qty: 2, unit_price: 100, kind: 'labor' as const }, // 200
    ];
    const s = summarizeProject(items, [{ item_id: 'a', pct: 100 }, { item_id: 'm', pct: 50 }], [], 0);
    expect(s.contractHT).toBe(1500);
    expect(s.earnedHT).toBe(1150); // 1000 + 50 % de 300
    expect(s.progressPct).toBe(76.67);
  });
});

describe('summarizeProject — avenants acceptés', () => {
  const items = [{ id: 'i1', qty: 1, unit_price: 1_000_000 }];
  it('sans avenant : résultat inchangé', () => {
    const a = summarizeProject(items, [{ item_id: 'i1', pct: 50 }], [], 0);
    const b = summarizeProject(items, [{ item_id: 'i1', pct: 50 }], [], 0, []);
    expect(b).toEqual(a);
    expect(a).toMatchObject({ contractHT: 1_000_000, earnedHT: 500_000, remainingHT: 500_000, progressPct: 50 });
  });
  it('plus-value avancée + moins-value : marché 1 400 000, réalisé 700 000', () => {
    const s = summarizeProject(items, [{ item_id: 'i1', pct: 50 }], [{ kind: 'material', amount: 300_000 }], 0, [
      { id: 'a1', qty: 1, unit_price: 500_000, sign: 1, pct: 40 },
      { id: 'a2', qty: 1, unit_price: 100_000, sign: -1, pct: 0 },
    ]);
    expect(s).toMatchObject({ contractHT: 1_400_000, earnedHT: 700_000, remainingHT: 700_000, progressPct: 50, marginToDate: 400_000 });
  });
  it('remise du devis : elle ne s’applique pas à l’avenant', () => {
    const s = summarizeProject(items, [{ item_id: 'i1', pct: 100 }], [], 10, [{ id: 'a1', qty: 2, unit_price: 100_000, sign: 1, pct: 50 }]);
    expect(s.contractHT).toBe(900_000 + 200_000);
    expect(s.earnedHT).toBe(900_000 + 100_000);
  });
  it('la valeur réalisée ne dépasse jamais le marché (moins-value sur un devis déjà fini)', () => {
    const s = summarizeProject(items, [{ item_id: 'i1', pct: 100 }], [], 0, [{ id: 'a2', qty: 1, unit_price: 200_000, sign: -1, pct: 0 }]);
    expect(s).toMatchObject({ contractHT: 800_000, earnedHT: 800_000, remainingHT: 0, progressPct: 100 });
  });
  it('arrondi au centime comme la base : 3 × 33,33 à 33,33 %', () => {
    const s = summarizeProject([], [], [], 0, [{ id: 'a1', qty: 3, unit_price: 33.33, sign: 1, pct: 33.33 }]);
    expect(s.contractHT).toBe(99.99);
    expect(s.earnedHT).toBe(33.33);
  });
});
