'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Json } from '@devispro/db';
import { keys, throwIf, useOptimisticList, type TemplateItemRow, type TemplateRow } from './queries';
import { supabaseBrowser } from './supabase/client';

/** Modèles de devis de l'entreprise (les modèles par métier livrés avec l'application sont dans `@devispro/core`). */
export function useTemplates(tenantId: string, initialData?: TemplateRow[]) {
  return useQuery({
    queryKey: keys.templates(tenantId),
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from('quote_templates').select('*').eq('tenant_id', tenantId).order('name');
      throwIf(error);
      return data;
    },
    initialData,
  });
}

export function useDeleteTemplate(tenantId: string) {
  return useOptimisticList<TemplateRow, string>(
    keys.templates(tenantId),
    async (id) => {
      const { error } = await supabaseBrowser().from('quote_templates').delete().eq('id', id);
      throwIf(error);
    },
    (old, id) => old.filter((t) => t.id !== id),
  );
}

export async function fetchTemplateItems(templateId: string): Promise<TemplateItemRow[]> {
  const { data, error } = await supabaseBrowser().from('quote_template_items').select('*').eq('template_id', templateId).order('position');
  throwIf(error);
  return data;
}

/** Enregistre un devis comme modèle (copie faite par le serveur, atomique). */
export function useSaveQuoteAsTemplate(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { quoteId: string; name: string; trade: string | null }) => {
      const { error } = await supabaseBrowser().rpc('save_quote_as_template', {
        p_quote: v.quoteId,
        p_name: v.name,
        p_trade: v.trade,
        p_template: crypto.randomUUID(),
      });
      throwIf(error);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.templates(tenantId) }),
  });
}

export interface NewQuoteLine {
  label: string;
  unit: string;
  qty: number;
  unit_price: number;
  breakdown: Json | null;
  /** Absent = article. Une main d'œuvre en % garde son pourcentage (migration 0009). */
  kind?: 'article' | 'labor';
  pct?: number | null;
}

/** Crée un devis brouillon et ses lignes ; si les lignes échouent, le brouillon vide est supprimé. */
export function useCreateQuoteFromLines(tenantId: string, userId: string, currency: string, defaultTva: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title: string; client_id: string | null; notes: string | null; lines: NewQuoteLine[] }) => {
      const db = supabaseBrowser();
      const id = crypto.randomUUID();
      const quote = await db.from('quotes').insert({
        id,
        tenant_id: tenantId,
        title: input.title,
        client_id: input.client_id,
        notes: input.notes,
        currency,
        tva_rate: defaultTva,
        created_by: userId,
      });
      throwIf(quote.error);
      if (input.lines.length > 0) {
        const items = await db.from('quote_items').insert(
          input.lines.map((l, i) => ({
            id: crypto.randomUUID(),
            tenant_id: tenantId,
            quote_id: id,
            position: i + 1,
            label: l.label,
            unit: l.unit,
            qty: l.qty,
            unit_price: l.unit_price,
            breakdown: l.breakdown,
            kind: l.kind ?? 'article',
            pct: l.pct ?? null,
          })),
        );
        if (items.error) {
          await db.from('quotes').delete().eq('id', id);
          throwIf(items.error);
        }
      }
      return id;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.quotes(tenantId) }),
  });
}
