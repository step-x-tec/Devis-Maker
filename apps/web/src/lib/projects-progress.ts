import { projectsProgress } from '@devispro/core';
import { fetchAll } from './paginate';
import { linesByQuote, loadAcceptedAmendments } from './amendment-data';

/** Client Supabase (serveur ou navigateur) : seule la lecture est utilisée. */
type Reader = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

const CHUNK = 100; // identifiants par requête : une longue liste d'UUID dépasserait la limite d'URL de la passerelle

/**
 * Avancement global (0–100) des chantiers donnés : relit leurs lignes de devis et l'avancement saisi, puis applique
 * le même calcul que la fiche chantier. Lecture seule.
 */
export async function loadProjectsProgress(
  supabase: Reader,
  projects: { id: string; quote_id: string }[],
  quotes: { id: string; discount_pct: number | string }[],
): Promise<Record<string, number>> {
  if (projects.length === 0) return {};
  const chunk = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, (i + 1) * CHUNK));
  const [itemChunks, progressChunks, amendments] = await Promise.all([
    Promise.all(
      chunk(projects.map((p) => p.quote_id)).map((ids) =>
        fetchAll<{ id: string; quote_id: string; qty: number; unit_price: number; kind: 'article' | 'labor'; pct: number | null; client_supplied: boolean }>((from, to) =>
          supabase.from('quote_items').select('id,quote_id,qty,unit_price,kind,pct,client_supplied').in('quote_id', ids).order('id').range(from, to),
        ),
      ),
    ),
    Promise.all(
      chunk(projects.map((p) => p.id)).map((ids) =>
        fetchAll<{ item_id: string; project_id: string; pct: number }>((from, to) =>
          supabase.from('item_progress').select('item_id,project_id,pct').in('project_id', ids).order('item_id').range(from, to),
        ),
      ),
    ),
    loadAcceptedAmendments(supabase, projects.map((p) => p.quote_id)),
  ]);
  const discount = new Map(quotes.map((q) => [q.id, Number(q.discount_pct)]));
  return projectsProgress(
    projects,
    itemChunks.flat().map((i) => ({ ...i, qty: Number(i.qty), unit_price: Number(i.unit_price), pct: i.pct == null ? null : Number(i.pct) })),
    progressChunks.flat().map((r) => ({ ...r, pct: Number(r.pct) })),
    discount,
    linesByQuote(amendments.lines),
  );
}
