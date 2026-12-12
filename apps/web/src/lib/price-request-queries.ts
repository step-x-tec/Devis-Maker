'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Row } from '@devispro/db';
import { throwIf } from './queries';
import { fetchAll } from './paginate';
import { supabaseBrowser } from './supabase/client';

export type PriceRequestRow = Row<'price_requests'>;
export type PriceRequestLineRow = Row<'price_request_lines'>;
export interface ItemPriceRow {
  id: string;
  unit_price: number;
}

/** `token_hash` n'est lisible par personne : on liste TOUJOURS les colonnes (un `select('*')` serait refusé). */
export const PRICE_REQUEST_COLUMNS =
  'id,tenant_id,quote_id,supplier_name,title,note,markup_pct,auto_apply,status,expires_at,submitted_at,responder_name,responder_comment,offer_valid_until,applied_at,created_by,created_at,updated_at';

export const priceRequestKeys = {
  quote: (quoteId: string) => ['price-requests', 'quote', quoteId] as const,
  lines: (quoteId: string) => ['price-request-lines', 'quote', quoteId] as const,
  prices: (quoteId: string) => ['price-requests', 'item-prices', quoteId] as const,
};

/* L'état, les prix reçus et les totaux viennent de la base : on recharge après chaque écriture, sans mise à jour « optimiste ». */

export function useQuotePriceRequests(quoteId: string, initialData?: PriceRequestRow[]) {
  return useQuery({
    queryKey: priceRequestKeys.quote(quoteId),
    queryFn: () =>
      fetchAll<PriceRequestRow>((from, to) =>
        supabaseBrowser().from('price_requests').select(PRICE_REQUEST_COLUMNS).eq('quote_id', quoteId).order('created_at', { ascending: false }).order('id').range(from, to),
      ),
    initialData,
  });
}

export function useRequestLines(quoteId: string, requestIds: readonly string[], initialData?: PriceRequestLineRow[]) {
  return useQuery({
    queryKey: [...priceRequestKeys.lines(quoteId), [...requestIds].sort().join(',')],
    enabled: requestIds.length > 0,
    queryFn: () =>
      fetchAll<PriceRequestLineRow>((from, to) =>
        supabaseBrowser().from('price_request_lines').select('*').in('request_id', [...requestIds]).order('request_id').order('position').order('id').range(from, to),
      ),
    initialData,
  });
}

/** Prix actuels des lignes du devis (comparés aux prix reçus). */
export function useItemPrices(quoteId: string, initialData?: ItemPriceRow[]) {
  return useQuery({
    queryKey: priceRequestKeys.prices(quoteId),
    queryFn: () =>
      fetchAll<ItemPriceRow>((from, to) => supabaseBrowser().from('quote_items').select('id,unit_price').eq('quote_id', quoteId).order('position').order('id').range(from, to)),
    initialData,
  });
}

function useRefresh(quoteId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: priceRequestKeys.quote(quoteId) }),
      qc.invalidateQueries({ queryKey: priceRequestKeys.lines(quoteId) }),
      qc.invalidateQueries({ queryKey: priceRequestKeys.prices(quoteId) }),
    ]);
}

export interface NewPriceRequest {
  id: string;
  supplier: string;
  title: string;
  note: string | null;
  markup: number;
  autoApply: boolean;
  expiresDays: number;
  items: string[];
}

/** Crée la demande : renvoie le jeton EN CLAIR (affiché une seule fois ; la base n'en garde que l'empreinte). */
export function useCreatePriceRequest(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (v: NewPriceRequest) => {
      const { data, error } = await supabaseBrowser().rpc('create_price_request', {
        p_id: v.id,
        p_quote: quoteId,
        p_supplier: v.supplier,
        p_title: v.title,
        p_note: v.note,
        p_markup: v.markup,
        p_auto_apply: v.autoApply,
        p_expires_days: v.expiresDays,
        p_items: v.items,
      });
      throwIf(error);
      return data as string;
    },
    onSettled: refresh,
  });
}

/** Nouveau lien : l'ancien cesse de fonctionner. Prolonge la validité si `days` est donné. */
export function useRotatePriceRequest(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (v: { id: string; days: number }) => {
      const { data, error } = await supabaseBrowser().rpc('rotate_price_request_token', { p_request: v.id, p_expires_days: v.days });
      throwIf(error);
      return data as string;
    },
    onSettled: refresh,
  });
}

export function useRevokePriceRequest(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabaseBrowser().rpc('revoke_price_request', { p_request: id });
      throwIf(error);
    },
    onSettled: refresh,
  });
}

/** Applique les prix reçus (+ marge) aux lignes du devis : renvoie le nombre de lignes mises à jour. */
export function useApplyPriceRequest(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (v: { id: string; markup: number }) => {
      const { data, error } = await supabaseBrowser().rpc('apply_price_request', { p_request: v.id, p_markup: v.markup });
      throwIf(error);
      return data as number;
    },
    onSettled: refresh,
  });
}

export function useDeletePriceRequest(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabaseBrowser().from('price_requests').delete().eq('id', id).select('id');
      throwIf(error);
      if (!data || data.length === 0) throw new Error("Suppression refusée : vous n'avez pas le droit de supprimer ceci.");
    },
    onSettled: refresh,
  });
}
