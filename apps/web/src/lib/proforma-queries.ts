'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Row } from '@devispro/db';
import { throwIf } from './queries';
import { fetchAll } from './paginate';
import { billingKeys } from './billing-queries';
import { supabaseBrowser } from './supabase/client';

export type ProformaRow = Row<'proformas'>;

export const proformaKeys = {
  quote: (quoteId: string) => ['proformas', 'quote', quoteId] as const,
};

/** Un UPDATE/DELETE bloqué par la sécurité ne renvoie AUCUNE erreur : on vérifie qu'une ligne a bien changé. */
function assertAffected(rows: unknown[] | null, message = "Modification refusée : vous n'avez pas le droit de modifier ceci.") {
  if (!rows || rows.length === 0) throw new Error(message);
}

/* Numéro, montants et instantané sont écrits par la base à l'émission : on recharge après chaque écriture, sans mise à jour « optimiste ». */

export function useQuoteProformas(quoteId: string, initialData?: ProformaRow[]) {
  return useQuery({
    queryKey: proformaKeys.quote(quoteId),
    queryFn: () =>
      fetchAll<ProformaRow>((from, to) =>
        supabaseBrowser().from('proformas').select('*').eq('quote_id', quoteId).order('created_at', { ascending: false }).order('id').range(from, to),
      ),
    initialData,
  });
}

function useRefresh(quoteId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: proformaKeys.quote(quoteId) }),
      // une conversion crée une tranche de facture
      qc.invalidateQueries({ queryKey: billingKeys.quote(quoteId) }),
      qc.invalidateQueries({ queryKey: ['invoices', 'all'] }),
    ]);
}

/** Crée un brouillon (validité et note modifiables). `id` vient de l'appelant : un double clic ne crée pas de doublon. */
export function useAddProforma(tenantId: string, userId: string, quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (v: { id: string; valid_until: string | null; notes: string | null }) => {
      const { error } = await supabaseBrowser()
        .from('proformas')
        .insert({ id: v.id, tenant_id: tenantId, quote_id: quoteId, valid_until: v.valid_until, notes: v.notes, created_by: userId });
      throwIf(error);
    },
    onSettled: refresh,
  });
}

export function useUpdateProforma(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (v: { id: string; patch: Partial<Pick<ProformaRow, 'valid_until' | 'notes'>> }) => {
      const { data, error } = await supabaseBrowser().from('proformas').update(v.patch).eq('id', v.id).select('id');
      throwIf(error);
      assertAffected(data);
    },
    onSettled: refresh,
  });
}

/** Émet un brouillon (numéro, date et instantané attribués par la base) ou annule une pro forma émise. */
export function useSetProformaStatus(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (v: { id: string; status: 'issued' | 'void' }) => {
      const { data, error } = await supabaseBrowser().from('proformas').update({ status: v.status }).eq('id', v.id).select('id');
      throwIf(error);
      assertAffected(data);
    },
    onSettled: refresh,
  });
}

export function useDeleteProforma(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabaseBrowser().from('proformas').delete().eq('id', id).select('id');
      throwIf(error);
      assertAffected(data, 'Suppression refusée : seul un brouillon peut être supprimé.');
    },
    onSettled: refresh,
  });
}

/** Convertit une pro forma émise en tranche de facture planifiée (devis accepté, montant identique). Renvoie l'id de la facture. */
export function useConvertProforma(quoteId: string) {
  const refresh = useRefresh(quoteId);
  return useMutation({
    mutationFn: async (v: { id: string; invoiceId: string }) => {
      const { data, error } = await supabaseBrowser().rpc('convert_proforma', { p_proforma: v.id, p_invoice: v.invoiceId });
      throwIf(error);
      return data as string;
    },
    onSettled: refresh,
  });
}
