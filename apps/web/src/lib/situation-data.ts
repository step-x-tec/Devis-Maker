import 'server-only';
import { summarizeProject, type AmendmentProgressLine } from '@devispro/core';
import { fetchAll } from './paginate';

/** Client Supabase serveur : seule la lecture est utilisée. */
type Reader = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface SituationProgress {
  /** Valeur des travaux réalisés HT (remise du devis comprise). */
  earnedHT: number;
  progressPct: number;
  tvaRate: number;
}

/**
 * Avancement du chantier lié au devis, pour proposer une facture de situation. `null` : pas de chantier démarré (rien à facturer à l'avancement).
 * Même calcul que la fiche chantier (`summarizeProject`, avenants acceptés compris) : le montant proposé suit exactement l'avancement que l'artisan y voit.
 */
export async function loadSituationProgress(supabase: Reader, tenantId: string, quoteId: string, tvaRate: number, discountPct: number, amendmentLines: readonly AmendmentProgressLine[] = []): Promise<SituationProgress | null> {
  const project = await supabase.from('projects').select('id').eq('quote_id', quoteId).eq('tenant_id', tenantId).maybeSingle();
  if (project.error) throw new Error(project.error.message);
  if (!project.data) return null;
  const projectId = project.data.id as string;

  const [items, progress] = await Promise.all([
    fetchAll<{ id: string; qty: number | string; unit_price: number | string; kind: 'article' | 'labor'; pct: number | string | null; client_supplied: boolean | null; breakdown: unknown }>((from, to) =>
      supabase.from('quote_items').select('id,qty,unit_price,kind,pct,client_supplied,breakdown').eq('quote_id', quoteId).order('position').order('created_at').order('id').range(from, to),
    ),
    fetchAll<{ item_id: string; pct: number | string }>((from, to) => supabase.from('item_progress').select('item_id,pct').eq('project_id', projectId).order('item_id').range(from, to)),
  ]);

  const summary = summarizeProject(
    items.map((i) => ({ id: i.id, qty: Number(i.qty), unit_price: Number(i.unit_price), kind: i.kind, pct: i.pct === null ? null : Number(i.pct), client_supplied: i.client_supplied, breakdown: i.breakdown })),
    progress.map((p) => ({ item_id: p.item_id, pct: Number(p.pct) })),
    [],
    discountPct,
    amendmentLines,
  );
  return { earnedHT: summary.earnedHT, progressPct: summary.progressPct, tvaRate };
}
