import { describe, expect, it } from 'vitest';
import { projectsProgress } from './projects-progress';
import { summarizeProject } from './project';

const items = [
  { id: 'a', quote_id: 'q1', qty: 2, unit_price: 1000, kind: 'article' as const, pct: null },
  { id: 'b', quote_id: 'q1', qty: 1, unit_price: 2000, kind: 'article' as const, pct: null },
  { id: 'c', quote_id: 'q2', qty: 1, unit_price: 500, kind: 'article' as const, pct: null },
];

describe('projectsProgress', () => {
  it('donne la même valeur que summarizeProject, chantier par chantier', () => {
    const progress = [
      { item_id: 'a', project_id: 'p1', pct: 100 },
      { item_id: 'b', project_id: 'p1', pct: 25 },
      { item_id: 'c', project_id: 'p2', pct: 40 },
    ];
    const out = projectsProgress([{ id: 'p1', quote_id: 'q1' }, { id: 'p2', quote_id: 'q2' }], items, progress, new Map());
    expect(out.p1).toBe(summarizeProject(items.slice(0, 2), progress.slice(0, 2).map(({ item_id, pct }) => ({ item_id, pct })), [], 0).progressPct);
    expect(out.p1).toBe(62.5);
    expect(out.p2).toBe(40);
  });
  it('sans avancement saisi : 0 %, sans lignes : 0 %', () => {
    const out = projectsProgress([{ id: 'p1', quote_id: 'q1' }, { id: 'p9', quote_id: 'qX' }], items, [], new Map());
    expect(out).toEqual({ p1: 0, p9: 0 });
  });
  it('ne mélange pas deux chantiers', () => {
    const out = projectsProgress([{ id: 'p1', quote_id: 'q1' }], items, [{ item_id: 'a', project_id: 'AUTRE', pct: 100 }], new Map());
    expect(out.p1).toBe(0);
  });
});
