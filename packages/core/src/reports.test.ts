import { describe, expect, it } from 'vitest';
import type { Breakdown } from './pricing';
import {
  activityReport,
  buildSiteReport,
  inRange,
  laborByPerson,
  laborByProject,
  materialLines,
  monthsOf,
  profitTotals,
  projectResults,
  rankByMargin,
  resolvePeriod,
  topClients,
  topItems,
  type ReportData,
} from './reports';

const bd: Breakdown = {
  v: 1,
  fg_pct: 0,
  margin_pct: 0,
  components: [
    { kind: 'material', label: 'Ciment', unit: 'sac', qty: 7, cost: 6000 },
    { kind: 'labor', label: 'Maçon', unit: 'j', qty: 1, cost: 20000 },
  ],
};
// Ligne a : 40 000 (sans sous-détail). Ligne b : 450 000, budget ×5 = matériaux 210 000 / main d'œuvre 100 000.
const items = [
  { id: 'a', quote_id: 'q1', label: 'Hourdis', unit: 'm²', qty: 10, unit_price: 4000 },
  { id: 'b', quote_id: 'q1', label: 'Béton', unit: 'm³', qty: 5, unit_price: 90000, breakdown: bd },
];
const quote = { id: 'q1', client_id: 'c1', number: 'DEV-1', title: 'Villa', status: 'accepted' as const, currency: 'XOF', discount_pct: 0, total: 1000, issued_on: '2026-12-02' };
const project = (id: string) => ({ id, name: `Chantier ${id}`, status: 'active' as const, quote_id: 'q1', started_on: '2026-12-01', due_on: null });
const prog = (project_id: string, pa: number, pb: number) => [
  { item_id: 'a', project_id, pct: pa, qty_purchased: 0, qty_used: 0 },
  { item_id: 'b', project_id, pct: pb, qty_purchased: 0, qty_used: 0 },
];
const exp = (project_id: string, kind: 'material' | 'labor', amount: number, extra: object = {}) => ({ project_id, incurred_on: '2026-12-05', kind, label: 'x', amount, qty: null, unit: null, supplier: null, ...extra });

describe('périodes', () => {
  it('mois, mois dernier (janvier → décembre précédent), trimestre, année', () => {
    expect(resolvePeriod('month', '2026-12-12')).toMatchObject({ from: '2026-12-01', to: '2026-12-31', label: 'Décembre 2026' });
    expect(resolvePeriod('prev_month', '2026-01-15')).toMatchObject({ from: '2025-12-01', to: '2025-12-31', label: 'Décembre 2025' });
    expect(resolvePeriod('prev_month', '2026-03-01')).toMatchObject({ from: '2026-02-01', to: '2026-02-28' });
    expect(resolvePeriod('quarter', '2026-11-05')).toMatchObject({ from: '2026-10-01', to: '2026-12-31', label: '4e trimestre 2026' });
    expect(resolvePeriod('quarter', '2026-02-05').label).toBe('1er trimestre 2026');
    expect(resolvePeriod('year', '2026-12-12')).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
    expect(resolvePeriod('all', '2026-12-12')).toMatchObject({ from: null, to: null });
  });
  it('inRange : bornes incluses, horodatage ISO accepté, date vide refusée', () => {
    const r = resolvePeriod('month', '2026-12-12');
    expect(inRange('2026-12-01', r)).toBe(true);
    expect(inRange('2026-12-31T23:59:59Z', r)).toBe(true);
    expect(inRange('2026-11-30', r)).toBe(false);
    expect(inRange(null, r)).toBe(false);
    expect(inRange('1999-01-01', resolvePeriod('all', '2026-12-12'))).toBe(true);
  });
  it('monthsOf : mois de la période jusqu’à aujourd’hui ; « tout » = 12 derniers mois', () => {
    expect(monthsOf(resolvePeriod('quarter', '2026-11-05'), '2026-11-05')).toEqual(['2026-10', '2026-11']);
    const all = monthsOf(resolvePeriod('all', '2026-12-12'), '2026-12-12');
    expect(all).toHaveLength(12);
    expect(all[0]).toBe('2026-01');
    expect(all.at(-1)).toBe('2026-12');
  });
});

describe('rentabilité des chantiers', () => {
  const base = { quotes: [quote], items };
  it('chantier rentable : marge à date, prévision à la fin, aucune nature au-dessus du prévu', () => {
    const [r] = projectResults({ ...base, projects: [project('p1')], progress: prog('p1', 100, 50), expenses: [exp('p1', 'material', 100000), exp('p1', 'labor', 30000)] });
    expect(r).toMatchObject({ verdict: 'profit', contractHT: 490000, earnedHT: 265000, spent: 130000, margin: 135000, marginPct: 50.94, progressPct: 54.08, worstKind: null });
    expect(r!.forecastMargin).toBeCloseTo(249615.38, 1);
  });
  it('chantier en perte : repère la nature qui dépasse le plus le prévu à ce stade', () => {
    const [r] = projectResults({ ...base, projects: [project('p1')], progress: prog('p1', 100, 50), expenses: [exp('p1', 'material', 150000), exp('p1', 'labor', 120000)] });
    expect(r).toMatchObject({ verdict: 'loss', margin: -5000 });
    expect(r!.worstKind).toEqual({ kind: 'labor', over: 70000 });
  });
  it('« inconnu » : sans dépense saisie (sinon marge 100 % trompeuse) ou sans avancement', () => {
    const [a] = projectResults({ ...base, projects: [project('p1')], progress: prog('p1', 100, 50), expenses: [] });
    expect(a).toMatchObject({ verdict: 'unknown', unknownReason: 'no_expenses', forecastMargin: null });
    const [b] = projectResults({ ...base, projects: [project('p1')], progress: [], expenses: [exp('p1', 'material', 1000)] });
    expect(b).toMatchObject({ verdict: 'unknown', unknownReason: 'no_progress' });
  });
  it('pas de prévision sous 10 % d’avancement', () => {
    const [r] = projectResults({ ...base, projects: [project('p1')], progress: prog('p1', 20, 0), expenses: [exp('p1', 'material', 1000)] });
    expect(r!.progressPct).toBeLessThan(10);
    expect(r!.forecastMargin).toBeNull();
  });
  it('totaux sans les « inconnus » ; classement du plus rentable au moins rentable', () => {
    const rows = projectResults({
      ...base,
      projects: [project('p1'), project('p2'), project('p3')],
      progress: [...prog('p1', 100, 50), ...prog('p2', 100, 50), ...prog('p3', 100, 50)],
      expenses: [exp('p1', 'material', 100000), exp('p1', 'labor', 30000), exp('p2', 'material', 150000), exp('p2', 'labor', 120000)],
    });
    expect(profitTotals(rows)).toMatchObject({ earnedHT: 530000, spent: 400000, margin: 130000, marginPct: 24.53, counts: { profit: 1, loss: 1, unknown: 1 } });
    expect(rankByMargin(rows).map((r) => r.id)).toEqual(['p1', 'p2']);
  });
});

describe('main d’œuvre', () => {
  it('par chantier : dépensé contre prévu à ce stade, dépassement, part des dépenses', () => {
    const rows = projectResults({ quotes: [quote], items, projects: [project('p1')], progress: prog('p1', 100, 50), expenses: [exp('p1', 'material', 150000), exp('p1', 'labor', 120000)] });
    expect(laborByProject(rows)).toEqual([{ id: 'p1', name: 'Chantier p1', status: 'active', spent: 120000, plannedToDate: 50000, budget: 100000, over: 70000, sharePct: 44.4 }]);
  });
  it('par intervenant : sans casse ni accents, jours cumulés, « non renseigné » en dernier, hors main d’œuvre ignoré', () => {
    const people = laborByPerson([
      exp('p1', 'labor', 20000, { supplier: 'Koné Moussa', qty: 2, unit: 'jours' }),
      exp('p2', 'labor', 22500, { supplier: ' kone moussa ', qty: 1, unit: 'j' }),
      exp('p1', 'labor', 10000, { supplier: 'Équipe B' }),
      exp('p1', 'labor', 5000),
      exp('p1', 'material', 99999, { supplier: 'Koné Moussa' }),
    ]);
    expect(people.map((p) => [p.name, p.total, p.entries, p.projects, p.days])).toEqual([
      ['Koné Moussa', 42500, 2, 2, 3],
      ['Équipe B', 10000, 1, 1, null],
      ['Non renseigné', 5000, 1, 1, null],
    ]);
  });
});

describe('inventaire des matériaux', () => {
  it('prévu / acheté / utilisé / reste, repères triés, main d’œuvre exclue', () => {
    const its = [
      { id: 'a', quote_id: 'q', label: 'Ciment', unit: 'sac', qty: 10, unit_price: 1 },
      { id: 'b', quote_id: 'q', label: 'Sable', unit: 'm³', qty: 5, unit_price: 1 },
      { id: 'c', quote_id: 'q', label: 'Fer', unit: 'kg', qty: 4, unit_price: 1 },
      { id: 'd', quote_id: 'q', label: 'Maçon', unit: 'j', qty: 3, unit_price: 1, kind: 'labor' as const },
      { id: 'e', quote_id: 'q', label: 'Gravier', unit: 'm³', qty: 10, unit_price: 1 },
      { id: 'f', quote_id: 'q', label: 'Peinture', unit: 'l', qty: 8, unit_price: 1 },
    ];
    const p = (item_id: string, qty_purchased: number, qty_used: number) => ({ item_id, project_id: 'p', pct: 0, qty_purchased, qty_used });
    const lines = materialLines(its, [p('a', 12, 5), p('b', 5, 6), p('c', 3, 0), p('e', 10, 10)]);
    expect(lines.map((l) => [l.label, l.flag, l.stock])).toEqual([
      ['Sable', 'negative', -1],
      ['Ciment', 'overbought', 7],
      ['Fer', 'idle', 3],
      ['Gravier', null, 0],
      ['Peinture', null, 0],
    ]);
  });
});

describe('bilan d’activité', () => {
  const quotes = [
    { ...quote, id: 'qd', status: 'draft' as const },
    { ...quote, id: 'qs', status: 'sent' as const, total: 700 },
    { ...quote, id: 'qa', status: 'accepted' as const, total: 1000 },
    { ...quote, id: 'qr', status: 'rejected' as const, total: 300 },
    { ...quote, id: 'qn', status: 'accepted' as const, total: 5000, issued_on: '2026-11-10' },
  ];
  const invoices = [
    { id: 'i1', quote_id: 'qa', status: 'issued' as const, total: 500, paid: 200, issued_on: '2026-12-02', due_on: '2026-12-05' },
    { id: 'i2', quote_id: 'qn', status: 'issued' as const, total: 400, paid: 400, issued_on: '2026-11-12', due_on: null },
    { id: 'i3', quote_id: 'qa', status: 'planned' as const, total: 500, paid: 0, issued_on: null, due_on: null },
  ];
  const payments = [
    { invoice_id: 'i1', paid_on: '2026-12-03', amount: 200, method: 'cash' as const },
    { invoice_id: 'i2', paid_on: '2026-11-20', amount: 400, method: 'mobile_money' as const },
  ];
  const expenses = [exp('p1', 'material', 150), exp('p1', 'labor', 999, { incurred_on: '2026-11-30' }), exp('p1', 'labor', 50, { incurred_on: '2026-12-10' })];
  it('devis, factures, entrées, sorties et situation du jour', () => {
    const a = activityReport({ quotes, invoices, payments, expenses }, resolvePeriod('month', '2026-12-12'), '2026-12-12');
    expect(a.quotes).toEqual({ issued: 3, issuedTotal: 2000, accepted: 1, acceptedTotal: 1000, rejected: 1, open: 1, acceptanceRate: 33.3 });
    expect(a.invoiced).toEqual({ count: 1, total: 500 });
    expect(a.collected).toEqual({ total: 200, count: 1, byMethod: { cash: 200 } });
    expect(a.spent).toMatchObject({ total: 200, count: 2, byKind: { material: 150, labor: 50, equipment: 0, other: 0 } });
    expect(a.net).toBe(0);
    expect(a.outstanding).toEqual({ toCollect: 300, overdue: 300, overdueCount: 1 });
    expect(a.byMonth).toEqual([{ month: '2026-12', collected: 200, spent: 200 }]);
  });
  it('« tout » : 12 mois, tous les encaissements', () => {
    const a = activityReport({ quotes, invoices, payments, expenses }, resolvePeriod('all', '2026-12-12'), '2026-12-12');
    expect(a.collected.total).toBe(600);
    expect(a.spent.total).toBe(1199);
    expect(a.byMonth).toHaveLength(12);
    expect(a.byMonth.find((m) => m.month === '2026-11')).toEqual({ month: '2026-11', collected: 400, spent: 999 });
  });
});

describe('classements', () => {
  const all = resolvePeriod('all', '2026-12-12');
  it('top clients : total des devis acceptés et encaissé sur ces devis', () => {
    const data = {
      clients: [{ id: 'c1', name: 'SIG' }],
      quotes: [
        { ...quote, id: 'q1', client_id: 'c1', total: 1000 },
        { ...quote, id: 'q2', client_id: 'c1', total: 500 },
        { ...quote, id: 'q3', client_id: null, total: 300 },
        { ...quote, id: 'q4', client_id: 'c1', total: 9000, status: 'sent' as const },
      ],
      invoices: [{ id: 'i1', quote_id: 'q1', status: 'issued' as const, total: 1000, paid: 600, issued_on: null, due_on: null }],
      payments: [{ invoice_id: 'i1', paid_on: '2026-12-01', amount: 600, method: 'cash' as const }],
    };
    expect(topClients(data, all)).toEqual([
      { id: 'c1', name: 'SIG', quotes: 2, acceptedTotal: 1500, collected: 600 },
      { id: null, name: 'Sans client', quotes: 1, acceptedTotal: 300, collected: 0 },
    ]);
  });
  it('top articles : désignations regroupées sans casse ni accents, main d’œuvre et devis non acceptés exclus', () => {
    const data: Pick<ReportData, 'quotes' | 'items'> = {
      quotes: [{ ...quote, id: 'q1' }, { ...quote, id: 'q2' }, { ...quote, id: 'q3', status: 'sent' }],
      items: [
        { id: '1', quote_id: 'q1', label: 'Ciment', unit: 'sac', qty: 10, unit_price: 6000 },
        { id: '2', quote_id: 'q2', label: 'ciment ', unit: 'sac', qty: 5, unit_price: 6500 },
        { id: '3', quote_id: 'q1', label: 'Sable', unit: 'm³', qty: 2, unit_price: 100 },
        { id: '4', quote_id: 'q1', label: 'Maçon', unit: 'j', qty: 9, unit_price: 99999, kind: 'labor' },
        { id: '5', quote_id: 'q3', label: 'Ciment', unit: 'sac', qty: 100, unit_price: 6000 },
      ],
    };
    expect(topItems(data, all)).toEqual([
      { label: 'Ciment', unit: 'sac', quotes: 2, qty: 15, value: 92500 },
      { label: 'Sable', unit: 'm³', quotes: 1, qty: 2, value: 200 },
    ]);
  });
});

describe('rapport de chantier', () => {
  it('lignes (montant, avancement, valeur réalisée), dépenses du plus récent au plus ancien, matériaux et intervenants', () => {
    const data = {
      projects: [project('p1'), project('p2')],
      quotes: [quote],
      items,
      progress: [...prog('p1', 50, 100), { item_id: 'a', project_id: 'p2', pct: 100, qty_purchased: 0, qty_used: 0 }],
      expenses: [
        exp('p1', 'material', 100000, { incurred_on: '2026-12-01', label: 'Ciment' }),
        exp('p1', 'labor', 30000, { incurred_on: '2026-12-09', supplier: 'Koné', label: 'Maçon' }),
        exp('p2', 'material', 999),
      ],
    };
    const r = buildSiteReport(data, 'p1')!;
    expect(r.lines).toEqual([
      { label: 'Hourdis', unit: 'm²', qty: 10, amount: 40000, clientSupplied: false, pct: 50, earned: 20000 },
      { label: 'Béton', unit: 'm³', qty: 5, amount: 450000, clientSupplied: false, pct: 100, earned: 450000 },
    ]);
    expect(r.expenses.map((e) => e.label)).toEqual(['Maçon', 'Ciment']);
    expect(r.result).toMatchObject({ spent: 130000, earnedHT: 470000, verdict: 'profit' });
    expect(r.people.map((p) => p.name)).toEqual(['Koné']);
    expect(r.materials.map((m) => m.label)).toEqual(['Béton', 'Hourdis']);
    expect(buildSiteReport(data, 'absent')).toBeNull();
  });
});
