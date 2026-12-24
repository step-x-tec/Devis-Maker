'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { friendlyError } from '@devispro/core';
import { useToast } from '@devispro/ui';
import { billingKeys } from './billing-queries';
import { loadQuoteAmendments, type AmendmentRow, type QuoteAmendments } from './amendment-data';
import { supabaseBrowser } from './supabase/client';

export type { AmendmentItemRow, AmendmentRow, QuoteAmendments } from './amendment-data';

export const amendmentKeys = {
  quote: (quoteId: string) => ['amendments', 'quote', quoteId] as const,
};

/** Un UPDATE/DELETE bloqué par la sécurité ne renvoie AUCUNE erreur : on vérifie qu'une ligne a bien changé. */
function assertAffected(rows: unknown[] | null, message = "Modification refusée : vous n'avez pas le droit de modifier ceci.") {
  if (!rows || rows.length === 0) throw new Error(message);
}
const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

/* Numéro, montants et états sont écrits par la base : on recharge après chaque écriture, sans mise à jour « optimiste »
   (sauf l'avancement d'une ligne, qui ne change aucun montant). */

export function useQuoteAmendments(quoteId: string, initialData?: QuoteAmendments) {
  return useQuery({
    queryKey: amendmentKeys.quote(quoteId),
    queryFn: () => loadQuoteAmendments(supabaseBrowser(), quoteId),
    initialData,
  });
}

function useRefresh(quoteId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: amendmentKeys.quote(quoteId) }),
      // accepter / annuler un avenant change le plafond et les tranches planifiées
      qc.invalidateQueries({ queryKey: billingKeys.quote(quoteId) }),
      qc.invalidateQueries({ queryKey: ['invoices', 'all'] }),
    ]);
}

function useToastError() {
  const toast = useToast();
  return (e: unknown) => toast.error(friendlyError(e));
}

/** Crée un avenant en brouillon ; `id` vient de l'appelant (un double clic ne crée pas de doublon). */
export function useAddAmendment(tenantId: string, userId: string, quoteId: string) {
  const refresh = useRefresh(quoteId);
  const onError = useToastError();
  return useMutation({
    mutationFn: async (v: { id: string; title: string; reason: string | null; issued_on: string }) => {
      const { error } = await supabaseBrowser()
        .from('amendments')
        .insert({ id: v.id, tenant_id: tenantId, quote_id: quoteId, title: v.title, reason: v.reason, issued_on: v.issued_on, created_by: userId });
      fail(error);
    },
    onError,
    onSettled: refresh,
  });
}

export function useUpdateAmendment(quoteId: string) {
  const refresh = useRefresh(quoteId);
  const onError = useToastError();
  return useMutation({
    mutationFn: async (v: { id: string; title: string; reason: string | null; issued_on: string }) => {
      const { error, data } = await supabaseBrowser().from('amendments').update({ title: v.title, reason: v.reason, issued_on: v.issued_on }).eq('id', v.id).select('id');
      fail(error);
      assertAffected(data);
    },
    onError,
    onSettled: refresh,
  });
}

/** Accepter (accord du client marqué à la main, date facultative), refuser, reprendre en brouillon, annuler. */
export function useSetAmendmentStatus(quoteId: string) {
  const refresh = useRefresh(quoteId);
  const onError = useToastError();
  return useMutation({
    mutationFn: async (v: { id: string; status: AmendmentRow['status']; accepted_on?: string | null }) => {
      const patch: { status: AmendmentRow['status']; accepted_on?: string | null } = { status: v.status };
      if (v.accepted_on !== undefined) patch.accepted_on = v.accepted_on;
      const { error, data } = await supabaseBrowser().from('amendments').update(patch).eq('id', v.id).select('id');
      fail(error);
      assertAffected(data);
    },
    onError,
    onSettled: refresh,
  });
}

export function useDeleteAmendment(quoteId: string) {
  const refresh = useRefresh(quoteId);
  const onError = useToastError();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error, data } = await supabaseBrowser().from('amendments').delete().eq('id', id).select('id');
      fail(error);
      assertAffected(data, 'Suppression refusée : seul un avenant en brouillon ou refusé se supprime.');
    },
    onError,
    onSettled: refresh,
  });
}

export interface AmendmentLineValues {
  label: string;
  unit: string;
  qty: number;
  unit_price: number;
  sign: 1 | -1;
  base_item_id: string | null;
}

export function useAddAmendmentItem(tenantId: string, quoteId: string) {
  const refresh = useRefresh(quoteId);
  const onError = useToastError();
  return useMutation({
    mutationFn: async (v: AmendmentLineValues & { id: string; amendment_id: string; position: number }) => {
      const { error } = await supabaseBrowser().from('amendment_items').insert({ ...v, tenant_id: tenantId });
      fail(error);
    },
    onError,
    onSettled: refresh,
  });
}

export function useUpdateAmendmentItem(quoteId: string) {
  const refresh = useRefresh(quoteId);
  const onError = useToastError();
  return useMutation({
    mutationFn: async (v: AmendmentLineValues & { id: string }) => {
      const { id, ...patch } = v;
      const { error, data } = await supabaseBrowser().from('amendment_items').update(patch).eq('id', id).select('id');
      fail(error);
      assertAffected(data);
    },
    onError,
    onSettled: refresh,
  });
}

export function useDeleteAmendmentItem(quoteId: string) {
  const refresh = useRefresh(quoteId);
  const onError = useToastError();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error, data } = await supabaseBrowser().from('amendment_items').delete().eq('id', id).select('id');
      fail(error);
      assertAffected(data);
    },
    onError,
    onSettled: refresh,
  });
}

export interface AmendmentProgressFields {
  pct?: number;
  note?: string | null;
  done_on?: string | null;
  qty_purchased?: number;
  qty_used?: number;
}

/**
 * Avancement d'une ligne d'avenant accepté : mise à jour immédiate à l'écran (aucun montant n'en dépend côté base),
 * relecture ensuite. La date de réalisation à 100 % vient de la base.
 */
export function useSetAmendmentProgress(quoteId: string) {
  const qc = useQueryClient();
  const onError = useToastError();
  return useMutation({
    mutationFn: async (v: { id: string; fields: AmendmentProgressFields }) => {
      const { error, data } = await supabaseBrowser().from('amendment_items').update(v.fields).eq('id', v.id).select('id');
      fail(error);
      assertAffected(data);
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: amendmentKeys.quote(quoteId) });
      const prev = qc.getQueryData<QuoteAmendments>(amendmentKeys.quote(quoteId));
      if (prev) qc.setQueryData<QuoteAmendments>(amendmentKeys.quote(quoteId), { ...prev, items: prev.items.map((i) => (i.id === v.id ? { ...i, ...v.fields } : i)) });
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(amendmentKeys.quote(quoteId), ctx.prev);
      onError(e);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: amendmentKeys.quote(quoteId) }),
  });
}
