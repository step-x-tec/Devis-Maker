'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Row } from '@devispro/db';
import type { InvoiceInput, PaymentInput } from '@devispro/core';
import { throwIf } from './queries';
import { fetchAll } from './paginate';
import { supabaseBrowser } from './supabase/client';

export type InvoiceRow = Row<'invoices'>;
export type PaymentRow = Row<'payments'>;

export const billingKeys = {
  quote: (quoteId: string) => ['invoices', 'quote', quoteId] as const,
  payments: (quoteId: string) => ['payments', 'quote', quoteId] as const,
  all: (tenantId: string) => ['invoices', 'all', tenantId] as const,
};

/** Un UPDATE/DELETE bloqué par la sécurité ne renvoie AUCUNE erreur : on vérifie qu'une ligne a bien changé. */
function assertAffected(rows: unknown[] | null, message = "Modification refusée : vous n'avez pas le droit de modifier ceci.") {
  if (!rows || rows.length === 0) throw new Error(message);
}

/* Les montants (total, HT, TVA, encaissé) et les numéros sont calculés par la base : on recharge après chaque écriture, sans mise à jour « optimiste ». */

export function useQuoteInvoices(quoteId: string, initialData?: InvoiceRow[]) {
  return useQuery({
    queryKey: billingKeys.quote(quoteId),
    queryFn: () =>
      fetchAll<InvoiceRow>((from, to) =>
        supabaseBrowser().from('invoices').select('*').eq('quote_id', quoteId).order('position').order('created_at').order('id').range(from, to),
      ),
    initialData,
  });
}

export function useQuotePayments(quoteId: string, invoiceIds: readonly string[], initialData?: PaymentRow[]) {
  return useQuery({
    queryKey: [...billingKeys.payments(quoteId), [...invoiceIds].sort().join(',')],
    enabled: invoiceIds.length > 0,
    queryFn: () =>
      fetchAll<PaymentRow>((from, to) =>
        supabaseBrowser()
          .from('payments')
          .select('*')
          .in('invoice_id', [...invoiceIds])
          .order('paid_on', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to),
      ),
    initialData,
  });
}

export function useAllInvoices(tenantId: string, initialData?: InvoiceRow[]) {
  return useQuery({
    queryKey: billingKeys.all(tenantId),
    queryFn: () =>
      fetchAll<InvoiceRow>((from, to) =>
        supabaseBrowser().from('invoices').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).order('id').range(from, to),
      ),
    initialData,
  });
}

function useRefresh(tenantId: string, quoteId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: billingKeys.quote(quoteId) }),
      qc.invalidateQueries({ queryKey: billingKeys.payments(quoteId) }),
      qc.invalidateQueries({ queryKey: billingKeys.all(tenantId) }),
    ]);
}

/** Ajoute une tranche à l'échéancier (planifiée : modifiable, supprimable, sans numéro). */
export function useAddInvoice(tenantId: string, userId: string, quoteId: string) {
  const refresh = useRefresh(tenantId, quoteId);
  return useMutation({
    // `id` vient de l'appelant (tiré une fois par saisie) : un double clic réécrit la MÊME ligne et échoue au lieu de créer un doublon
    mutationFn: async (v: InvoiceInput & { id: string; position: number; notes?: string | null }) => {
      const { error } = await supabaseBrowser().from('invoices').insert({
        id: v.id,
        tenant_id: tenantId,
        quote_id: quoteId,
        label: v.label,
        position: v.position,
        mode: v.mode,
        pct: v.pct,
        requested: v.requested,
        due_on: v.due_on,
        notes: v.notes ?? null,
        created_by: userId,
      });
      throwIf(error);
    },
    onSettled: refresh,
  });
}

/** Modifie une tranche planifiée (libellé, mode, valeur, échéance) ou, pour une facture émise, l'échéance et la note. */
export function useUpdateInvoice(tenantId: string, quoteId: string) {
  const refresh = useRefresh(tenantId, quoteId);
  return useMutation({
    mutationFn: async (v: { id: string; patch: Partial<Pick<InvoiceRow, 'label' | 'mode' | 'pct' | 'requested' | 'due_on' | 'notes'>> }) => {
      const { data, error } = await supabaseBrowser().from('invoices').update(v.patch).eq('id', v.id).select('id');
      throwIf(error);
      assertAffected(data);
    },
    onSettled: refresh,
  });
}

/** Émet une tranche planifiée (numéro et date attribués par la base) ou annule une facture émise sans paiement. */
export function useSetInvoiceStatus(tenantId: string, quoteId: string) {
  const refresh = useRefresh(tenantId, quoteId);
  return useMutation({
    mutationFn: async (v: { id: string; status: 'issued' | 'void' }) => {
      const { data, error } = await supabaseBrowser().from('invoices').update({ status: v.status }).eq('id', v.id).select('id');
      throwIf(error);
      assertAffected(data);
    },
    onSettled: refresh,
  });
}

/** Supprime une tranche planifiée (une facture émise ne se supprime pas : on l'annule). */
export function useDeleteInvoice(tenantId: string, quoteId: string) {
  const refresh = useRefresh(tenantId, quoteId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabaseBrowser().from('invoices').delete().eq('id', id).select('id');
      throwIf(error);
      assertAffected(data, 'Suppression refusée : seule une tranche planifiée peut être supprimée.');
    },
    onSettled: refresh,
  });
}

export function useAddPayment(tenantId: string, userId: string, quoteId: string) {
  const refresh = useRefresh(tenantId, quoteId);
  return useMutation({
    mutationFn: async (v: PaymentInput & { id: string; invoiceId: string }) => {
      const { error } = await supabaseBrowser().from('payments').insert({
        id: v.id,
        tenant_id: tenantId,
        invoice_id: v.invoiceId,
        paid_on: v.paid_on,
        method: v.method,
        amount: v.amount,
        provider: v.method === 'mobile_money' || v.method === 'bank_transfer' ? v.provider : null,
        reference: v.reference,
        created_by: userId,
      });
      throwIf(error);
    },
    onSettled: refresh,
  });
}

/** « J'ai reçu un paiement » : une seule RPC crée la facture ponctuelle, l'émet et note le paiement (tout ou rien). */
export function useReceivePayment(tenantId: string, quoteId: string) {
  const refresh = useRefresh(tenantId, quoteId);
  return useMutation({
    mutationFn: async (v: PaymentInput & { id: string; label: string }) => {
      const { error } = await supabaseBrowser().rpc('receive_payment', {
        p_quote: quoteId,
        p_amount: v.amount,
        p_method: v.method,
        p_paid_on: v.paid_on,
        p_label: v.label,
        p_provider: v.provider,
        p_reference: v.reference,
        p_invoice: v.id,
      });
      throwIf(error);
    },
    onSettled: refresh,
  });
}

export function useDeletePayment(tenantId: string, quoteId: string) {
  const refresh = useRefresh(tenantId, quoteId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabaseBrowser().from('payments').delete().eq('id', id).select('id');
      throwIf(error);
      assertAffected(data, 'Suppression refusée.');
    },
    onSettled: refresh,
  });
}
