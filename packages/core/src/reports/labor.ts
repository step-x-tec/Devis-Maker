/** Contrôle de la main d'œuvre : coût par chantier contre le prévu, et par intervenant (champ « fournisseur / intervenant » des dépenses). */
import { normalizeTyped } from '../confirm';
import type { ProjectResult } from './profitability';
import type { ReportExpense } from './types';

export interface LaborProjectRow {
  id: string;
  name: string;
  status: ProjectResult['status'];
  spent: number;
  /** Main d'œuvre prévue À CE STADE d'avancement (null si le chantier n'a aucun sous-détail de prix). */
  plannedToDate: number | null;
  /** Prévu sur tout le chantier (null si aucun sous-détail). */
  budget: number | null;
  /** Dépassement = dépensé − prévu à ce stade (positif = au-dessus). */
  over: number | null;
  /** Part de la main d'œuvre dans toutes les dépenses du chantier (%). */
  sharePct: number | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function laborByProject(rows: readonly ProjectResult[]): LaborProjectRow[] {
  return rows
    .map((r) => {
      const s = r.summary;
      const spent = s.spentByKind.labor;
      const covered = s.budgetCoveragePct > 0 && s.budgetByKind.labor > 0;
      return {
        id: r.id,
        name: r.name,
        status: r.status,
        spent,
        plannedToDate: covered ? s.plannedToDateByKind.labor : null,
        budget: covered ? s.budgetByKind.labor : null,
        over: covered ? r2(spent - s.plannedToDateByKind.labor) : null,
        sharePct: s.spent > 0 ? Math.round((spent / s.spent) * 1000) / 10 : null,
      };
    })
    .filter((r) => r.spent > 0 || (r.budget ?? 0) > 0)
    .sort((a, b) => (b.over ?? -Infinity) - (a.over ?? -Infinity) || b.spent - a.spent);
}

export interface LaborPerson {
  key: string;
  name: string;
  total: number;
  entries: number;
  projects: number;
  /** Jours travaillés si les dépenses sont saisies en « jour(s) » ; null sinon. */
  days: number | null;
}

const DAY_UNITS = new Set(['j', 'jr', 'jrs', 'jour', 'jours']);
export const NO_PERSON = 'Non renseigné';

/** Total payé par intervenant, sur les seules dépenses de nature « main d'œuvre ». */
export function laborByPerson(expenses: readonly ReportExpense[], inPeriod: (date: string) => boolean = () => true): LaborPerson[] {
  const acc = new Map<string, { name: string; cents: number; entries: number; projects: Set<string>; days: number; hasDays: boolean }>();
  for (const e of expenses) {
    if (e.kind !== 'labor' || !inPeriod(e.incurred_on)) continue;
    const raw = (e.supplier ?? '').trim();
    const key = raw ? normalizeTyped(raw) : '';
    const a = acc.get(key) ?? { name: raw || NO_PERSON, cents: 0, entries: 0, projects: new Set<string>(), days: 0, hasDays: false };
    a.cents += Math.round(e.amount * 100);
    a.entries += 1;
    a.projects.add(e.project_id);
    if (e.qty !== null && e.unit && DAY_UNITS.has(normalizeTyped(e.unit).replace(/\./g, ''))) (a.days += e.qty), (a.hasDays = true);
    acc.set(key, a);
  }
  return [...acc.entries()]
    .map(([key, a]) => ({ key, name: a.name, total: a.cents / 100, entries: a.entries, projects: a.projects.size, days: a.hasDays ? Math.round(a.days * 100) / 100 : null }))
    .sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : b.total - a.total));
}
