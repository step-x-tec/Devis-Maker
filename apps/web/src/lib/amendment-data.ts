import type { AmendmentProgressLine, MarketAmendment } from '@devispro/core';
import type { Row } from '@devispro/db';
import { fetchAll } from './paginate';

/** Client Supabase (serveur ou navigateur) : seule la lecture est utilisée. */
type Reader = { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

const CHUNK = 100; // identifiants par requête : une longue liste d'UUID dépasserait la limite d'URL de la passerelle
const chunk = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, (i + 1) * CHUNK));

export interface AcceptedAmendment extends MarketAmendment {
  id: string;
  quote_id: string;
  number: string;
  title: string;
  subtotal: number;
}
export interface AcceptedAmendmentLine extends AmendmentProgressLine {
  amendment_id: string;
  quote_id: string;
}

/**
 * Avenants ACCEPTÉS des devis donnés, avec leurs lignes (l'avancement est lu avec elles). Lecture seule.
 * Sert au total du marché (plafond de facturation), à l'avancement et à la facture de situation : tout ce qui est calculé
 * ailleurs avec ces valeurs reprend EXACTEMENT les mêmes lignes.
 */
export async function loadAcceptedAmendments(supabase: Reader, quoteIds: string[]): Promise<{ amendments: AcceptedAmendment[]; lines: AcceptedAmendmentLine[] }> {
  if (quoteIds.length === 0) return { amendments: [], lines: [] };
  const rows = (
    await Promise.all(
      chunk(quoteIds).map((ids) =>
        fetchAll<{ id: string; quote_id: string; number: string; title: string; subtotal: number | string; tax_amount: number | string; total: number | string }>((from, to) =>
          supabase.from('amendments').select('id,quote_id,number,title,subtotal,tax_amount,total').in('quote_id', ids).eq('status', 'accepted').order('id').range(from, to),
        ),
      ),
    )
  ).flat();
  const amendments: AcceptedAmendment[] = rows.map((a) => ({
    id: a.id,
    quote_id: a.quote_id,
    number: a.number,
    title: a.title,
    status: 'accepted',
    subtotal: Number(a.subtotal),
    tax_amount: Number(a.tax_amount),
    total: Number(a.total),
  }));
  if (amendments.length === 0) return { amendments, lines: [] };
  const quoteOf = new Map(amendments.map((a) => [a.id, a.quote_id]));
  const items = (
    await Promise.all(
      chunk(amendments.map((a) => a.id)).map((ids) =>
        fetchAll<{ id: string; amendment_id: string; qty: number | string; unit_price: number | string; sign: number; pct: number | string }>((from, to) =>
          supabase.from('amendment_items').select('id,amendment_id,qty,unit_price,sign,pct').in('amendment_id', ids).order('id').range(from, to),
        ),
      ),
    )
  ).flat();
  const lines: AcceptedAmendmentLine[] = items.map((i) => ({
    id: i.id,
    amendment_id: i.amendment_id,
    quote_id: quoteOf.get(i.amendment_id)!,
    qty: Number(i.qty),
    unit_price: Number(i.unit_price),
    sign: i.sign === -1 ? -1 : 1,
    pct: Number(i.pct),
  }));
  return { amendments, lines };
}

/** Lignes d'avenants acceptés regroupées par devis. */
export function linesByQuote(lines: readonly AcceptedAmendmentLine[]): Map<string, AcceptedAmendmentLine[]> {
  const m = new Map<string, AcceptedAmendmentLine[]>();
  for (const l of lines) (m.get(l.quote_id) ?? m.set(l.quote_id, []).get(l.quote_id)!).push(l);
  return m;
}

export type AmendmentRow = Row<'amendments'>;
export type AmendmentItemRow = Row<'amendment_items'>;
export interface QuoteAmendments {
  amendments: AmendmentRow[];
  items: AmendmentItemRow[];
}
const num = (v: unknown) => Number(v ?? 0);

/** Tous les avenants d'un devis (quel que soit leur état) avec leurs lignes, montants convertis en nombres. */
export async function loadQuoteAmendments(supabase: Reader, quoteId: string): Promise<QuoteAmendments> {
  const rows = await fetchAll<AmendmentRow>((from, to) => supabase.from('amendments').select('*').eq('quote_id', quoteId).order('created_at').order('id').range(from, to));
  const amendments = rows.map((a) => ({ ...a, tva_rate: num(a.tva_rate), subtotal: num(a.subtotal), tax_amount: num(a.tax_amount), total: num(a.total) }));
  if (amendments.length === 0) return { amendments, items: [] };
  const itemRows = (
    await Promise.all(
      chunk(amendments.map((a) => a.id)).map((ids) =>
        fetchAll<AmendmentItemRow>((from, to) => supabase.from('amendment_items').select('*').in('amendment_id', ids).order('position').order('created_at').order('id').range(from, to)),
      ),
    )
  ).flat();
  const items = itemRows.map((i) => ({ ...i, qty: num(i.qty), unit_price: num(i.unit_price), sign: (i.sign === -1 ? -1 : 1) as 1 | -1, pct: num(i.pct), qty_purchased: num(i.qty_purchased), qty_used: num(i.qty_used) }));
  return { amendments, items };
}
