'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MAX_SECTIONS_PER_QUOTE, MAX_SECTION_TITLE } from '@devispro/core';
import type { Json } from '@devispro/db';
import { fetchAll } from './paginate';
import { keys, throwIf, useOptimisticList, type TemplateItemRow, type TemplateRow } from './queries';
import { supabaseBrowser } from './supabase/client';

/** Modèles de devis de l'entreprise : uniquement ceux que l'utilisateur crée (aucun modèle n'est livré avec l'application). */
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
  /** Titre du lot d'origine (modèles enregistrés depuis un devis à lots, migration 0013). */
  section?: string | null;
}

/** Crée un devis brouillon et ses lignes ; si les lignes échouent, le brouillon vide est supprimé. */
export function useCreateQuoteFromLines(tenantId: string, userId: string, currency: string, defaultTva: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title: string; client_id: string | null; notes: string | null; lines: NewQuoteLine[] }) => {
      const db = supabaseBrowser();
      const id = crypto.randomUUID();
      // Lots : un par titre distinct, dans l'ordre d'apparition
      const titles = [...new Set(input.lines.map((l) => l.section?.trim()).filter((t): t is string => !!t))].slice(0, MAX_SECTIONS_PER_QUOTE);
      const sectionIds = new Map(titles.map((t) => [t, crypto.randomUUID()]));
      const quote = await db.from('quotes').insert({
        id,
        tenant_id: tenantId,
        title: input.title,
        client_id: input.client_id,
        notes: input.notes,
        currency,
        tva_rate: defaultTva,
        numbering: titles.length > 0 ? 'lot' : 'flat',
        created_by: userId,
      });
      throwIf(quote.error);
      if (titles.length > 0) {
        const secs = await db.from('quote_sections').insert(titles.map((t, i) => ({ id: sectionIds.get(t)!, tenant_id: tenantId, quote_id: id, title: t.slice(0, MAX_SECTION_TITLE), position: i + 1 })));
        if (secs.error) {
          await db.from('quotes').delete().eq('id', id);
          throwIf(secs.error);
        }
      }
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
            section_id: l.section?.trim() ? sectionIds.get(l.section.trim()) ?? null : null,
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

/** Nombre de lignes par modèle (une seule lecture pour toute la liste). */
export function useTemplateCounts(tenantId: string, templateIds: string) {
  return useQuery({
    queryKey: ['template-counts', tenantId, templateIds],
    queryFn: async () => {
      const rows = await fetchAll<{ template_id: string }>((from, to) =>
        supabaseBrowser().from('quote_template_items').select('template_id').eq('tenant_id', tenantId).order('id').range(from, to),
      );
      const m = new Map<string, number>();
      for (const r of rows) m.set(r.template_id, (m.get(r.template_id) ?? 0) + 1);
      return m;
    },
  });
}

export interface TemplateEditLine {
  id: string;
  label: string;
  unit: string;
  qty: number;
  unit_price: number;
  /** Conservés tels quels (sous-détail de prix, main d'œuvre en %) : l'éditeur ne les modifie pas. */
  kind: 'article' | 'labor';
  pct: number | null;
  /** true = la ligne existe déjà en base (mise à jour) ; false = nouvelle ligne (insertion). */
  persisted: boolean;
}

/** Crée un modèle vide (le nom doit être unique dans l'entreprise). */
export function useCreateEmptyTemplate(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { name: string; trade: string | null }) => {
      const id = crypto.randomUUID();
      const { error } = await supabaseBrowser().from('quote_templates').insert({ id, tenant_id: tenantId, name: v.name, trade: v.trade });
      throwIf(error);
      return id;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.templates(tenantId) }),
  });
}

/**
 * Enregistre les modifications d'un modèle : en-tête, lignes retirées, lignes modifiées, lignes ajoutées.
 * Plusieurs écritures successives (pas une transaction) : en cas d'échec, le message l'indique et l'écran reste ouvert.
 */
export function useSaveTemplateEdit(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      templateId: string;
      head: { name: string; trade: string | null; notes: string | null };
      lines: TemplateEditLine[];
      removedIds: string[];
    }) => {
      const db = supabaseBrowser();
      const head = await db.from('quote_templates').update(v.head).eq('id', v.templateId).select('id');
      throwIf(head.error);
      if (!head.data?.length) throw new Error('Modèle introuvable ou droits insuffisants.');
      if (v.removedIds.length > 0) {
        const del = await db.from('quote_template_items').delete().in('id', v.removedIds).select('id');
        throwIf(del.error);
      }
      for (const [i, l] of v.lines.entries()) {
        const fields = { position: i + 1, label: l.label, unit: l.unit, qty: l.qty, ...(l.pct == null ? { unit_price: l.unit_price } : {}) };
        if (l.persisted) {
          const up = await db.from('quote_template_items').update(fields).eq('id', l.id).select('id');
          throwIf(up.error);
        } else {
          const ins = await db.from('quote_template_items').insert({ id: l.id, tenant_id: tenantId, template_id: v.templateId, ...fields, unit_price: l.unit_price, kind: l.kind, pct: l.pct });
          throwIf(ins.error);
        }
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: keys.templates(tenantId) });
      qc.invalidateQueries({ queryKey: ['template-counts', tenantId] });
    },
  });
}
