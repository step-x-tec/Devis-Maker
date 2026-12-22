import { describe, expect, it } from 'vitest';
import { daysBetween, siteLogSchema, siteReportText, siteSnagSchema, snagCounts, sortLogs, sortSnags } from './site-journal';

describe('siteLogSchema', () => {
  it('accepte une entrée complète et normalise les champs vides', () => {
    const r = siteLogSchema.parse({ log_on: '2026-12-10', weather: 'rain', workers: '8', summary: '  Coulage dalle  ', issues: '  ' });
    expect(r).toEqual({ log_on: '2026-12-10', weather: 'rain', workers: 8, summary: 'Coulage dalle', issues: null });
    expect(siteLogSchema.parse({ log_on: '2026-12-10', weather: '', workers: '', summary: 'x' })).toMatchObject({ weather: null, workers: null });
  });
  it('refuse ce que la base refuserait', () => {
    const base = { log_on: '2026-12-10', summary: 'x' };
    expect(siteLogSchema.safeParse({ ...base, summary: '   ' }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, summary: 'a'.repeat(2001) }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, issues: 'a'.repeat(1001) }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, weather: 'neige' }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, workers: '-1' }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, workers: '2.5' }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, workers: '5001' }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, workers: 'abc' }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, log_on: '1999-12-31' }).success).toBe(false);
    expect(siteLogSchema.safeParse({ ...base, log_on: '2026-13-40' }).success).toBe(false);
  });
});

describe('siteSnagSchema', () => {
  it('titre obligatoire, détails facultatifs', () => {
    expect(siteSnagSchema.parse({ title: ' Fissure ', location: '', detail: '', raised_on: '2026-12-10' })).toEqual({ title: 'Fissure', location: null, detail: null, raised_on: '2026-12-10' });
    expect(siteSnagSchema.safeParse({ title: ' ', raised_on: '2026-12-10' }).success).toBe(false);
    expect(siteSnagSchema.safeParse({ title: 'x', location: 'a'.repeat(121), raised_on: '2026-12-10' }).success).toBe(false);
    expect(siteSnagSchema.safeParse({ title: 'x', detail: 'a'.repeat(1001), raised_on: '2026-12-10' }).success).toBe(false);
  });
});

describe('tri et compteurs', () => {
  it('journal : le plus récent d’abord, à date égale le dernier créé', () => {
    const rows = [
      { id: 'a', log_on: '2026-12-09', created_at: '2026-12-09T08:00:00Z' },
      { id: 'b', log_on: '2026-12-10', created_at: '2026-12-10T08:00:00Z' },
      { id: 'c', log_on: '2026-12-10', created_at: '2026-12-10T15:00:00Z' },
    ];
    expect(sortLogs(rows).map((r) => r.id)).toEqual(['c', 'b', 'a']);
  });
  it('réserves : ouvertes d’abord (la plus ancienne en tête), puis levées (la plus récente en tête)', () => {
    const rows = [
      { id: 'r1', status: 'resolved' as const, raised_on: '2026-12-01', resolved_on: '2026-12-05', created_at: '1' },
      { id: 'o2', status: 'open' as const, raised_on: '2026-12-08', resolved_on: null, created_at: '2' },
      { id: 'o1', status: 'open' as const, raised_on: '2026-12-02', resolved_on: null, created_at: '3' },
      { id: 'r2', status: 'resolved' as const, raised_on: '2026-12-03', resolved_on: '2026-12-09', created_at: '4' },
    ];
    expect(sortSnags(rows).map((r) => r.id)).toEqual(['o1', 'o2', 'r2', 'r1']);
    expect(snagCounts(rows)).toEqual({ open: 2, resolved: 2 });
    expect(snagCounts([])).toEqual({ open: 0, resolved: 0 });
  });
  it('jours entre deux dates, sans effet de l’heure d’été', () => {
    expect(daysBetween('2026-12-10', '2026-12-21')).toBe(11);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-12-21', '2026-12-10')).toBe(-11);
  });
});

describe('siteReportText', () => {
  it('résume les 3 derniers travaux et les réserves ouvertes, sans montant', () => {
    const t = siteReportText({
      project: 'Villa Koffi',
      company: 'Atelier Bâti',
      today: '2026-12-21',
      logs: [
        { log_on: '2026-12-08', summary: 'Fondations', issues: null },
        { log_on: '2026-12-10', summary: 'Dalle\ndu salon', issues: 'pluie' },
        { log_on: '2026-12-12', summary: 'Poteaux', issues: null },
        { log_on: '2026-12-15', summary: 'Murs', issues: null },
      ],
      openSnags: [{ title: 'Fissure plafond', location: 'Chambre 2' }, { title: 'Peinture', location: null }],
    });
    expect(t).toContain('Point sur le chantier « Villa Koffi » au 21/12/2026 — Atelier Bâti');
    expect(t).toContain('• 15/12/2026 : Murs');
    expect(t).toContain('• 12/12/2026 : Poteaux');
    expect(t).toContain('• 10/12/2026 : Dalle du salon');
    expect(t).not.toContain('Fondations');
    expect(t).toContain('Réserves à reprendre (2) :');
    expect(t).toContain('• Fissure plafond (Chambre 2)');
    expect(t).toContain('• Peinture');
  });
  it('plafonne la liste des réserves', () => {
    const t = siteReportText({ project: 'P', company: 'C', today: '2026-12-21', logs: [], openSnags: Array.from({ length: 10 }, (_, i) => ({ title: `R${i}`, location: null })) });
    expect(t).toContain('• R7');
    expect(t).not.toContain('• R8');
    expect(t).toContain('… et 2 autres');
  });
});
