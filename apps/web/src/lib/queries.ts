'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Row } from '@devispro/db';
import { translationContentSchema, type ClientInput, type TranslationContent } from '@devispro/core';
import { fetchAll, seed } from './paginate';
import { supabaseBrowser } from './supabase/client';
import { writeOrThrow } from './outbox';

export type ClientRow = Row<'clients'>;
export type QuoteRow = Row<'quotes'>;
export type QuoteItemRow = Row<'quote_items'>;
export type QuoteSectionRow = Row<'quote_sections'>;
export type CatalogRow = Row<'catalog_items'>;
export type GlossaryRow = Row<'tenant_glossary'>;
export type TranslationRow = Row<'quote_translations'>;
export type LaborRateRow = Row<'labor_rates'>;
export type TemplateRow = Row<'quote_templates'>;
export type TemplateItemRow = Row<'quote_template_items'>;

export const keys = {
  clients: (tenantId: string) => ['clients', tenantId] as const,
  quotes: (tenantId: string) => ['quotes', tenantId] as const,
  quote: (id: string) => ['quote', id] as const,
  items: (quoteId: string) => ['items', quoteId] as const,
  catalog: (tenantId: string) => ['catalog', tenantId] as const,
  glossary: (tenantId: string) => ['glossary', tenantId] as const,
  labor: (tenantId: string) => ['labor-rates', tenantId] as const,
  templates: (tenantId: string) => ['templates', tenantId] as const,
  translation: (quoteId: string) => ['translation', quoteId] as const,
  aiCredits: (tenantId: string) => ['ai-credits', tenantId] as const,
};

/** Le numéro officiel d'un devis est attribué par le serveur : sans réseau, on le dit clairement plutôt que d'afficher une erreur technique. */
export function requireOnline(what: string) {
  if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error(`${what} demande une connexion : le numéro officiel est attribué par le serveur. Vos devis déjà ouverts restent modifiables.`);
}

export function throwIf(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message);
}

/* ───────────── Clients ───────────── */
export function useClients(tenantId: string, initialData?: ClientRow[]) {
  return useQuery({
    queryKey: keys.clients(tenantId),
    // Par tranches : PostgREST tronque en silence à 1000 lignes (voir lib/paginate.ts)
    queryFn: () =>
      fetchAll<ClientRow>((from, to) =>
        supabaseBrowser().from('clients').select('*').eq('tenant_id', tenantId).is('deleted_at', null).order('name').order('id').range(from, to),
      ),
    ...seed(initialData),
  });
}

/** Création optimiste : la ligne apparaît tout de suite avec un UUID généré côté client. */
export function useCreateClient(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ClientInput & { id: string }) =>
      writeOrThrow({ table: 'clients', action: 'insert', values: { ...input, tenant_id: tenantId }, label: `Client « ${input.name} » : création` }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: keys.clients(tenantId) });
      const prev = qc.getQueryData<ClientRow[]>(keys.clients(tenantId));
      const now = new Date().toISOString();
      const optimistic: ClientRow = {
        id: input.id,
        tenant_id: tenantId,
        name: input.name,
        email: input.email,
        phone: input.phone,
        address: input.address,
        tax_id: input.tax_id,
        notes: input.notes,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      };
      qc.setQueryData<ClientRow[]>(keys.clients(tenantId), (old = []) =>
        [...old, optimistic].sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx && qc.setQueryData(keys.clients(tenantId), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.clients(tenantId) }),
  });
}

export function useUpdateClient(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: ClientInput & { id: string }) =>
      writeOrThrow({ table: 'clients', action: 'update', values: patch, match: { column: 'id', value: id }, label: `Client « ${patch.name} » : modification` }),
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: keys.clients(tenantId) });
      const prev = qc.getQueryData<ClientRow[]>(keys.clients(tenantId));
      qc.setQueryData<ClientRow[]>(keys.clients(tenantId), (old = []) =>
        old.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx && qc.setQueryData(keys.clients(tenantId), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.clients(tenantId) }),
  });
}

/** Suppression « douce » : on garde la ligne (les devis existants y font référence). */
export function useArchiveClient(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      writeOrThrow({ table: 'clients', action: 'update', values: { deleted_at: new Date().toISOString() }, match: { column: 'id', value: id }, label: 'Client : suppression' }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.clients(tenantId) });
      const prev = qc.getQueryData<ClientRow[]>(keys.clients(tenantId));
      qc.setQueryData<ClientRow[]>(keys.clients(tenantId), (old = []) => old.filter((c) => c.id !== id));
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx && qc.setQueryData(keys.clients(tenantId), ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.clients(tenantId) }),
  });
}

/* ───────────── Devis ───────────── */
export function useQuotes(tenantId: string, initialData?: QuoteRow[]) {
  return useQuery({
    queryKey: keys.quotes(tenantId),
    // Par tranches : PostgREST tronque en silence à 1000 lignes (voir lib/paginate.ts)
    queryFn: () =>
      fetchAll<QuoteRow>((from, to) =>
        supabaseBrowser().from('quotes').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).order('id').range(from, to),
      ),
    ...seed(initialData),
  });
}

export function useCreateQuote(tenantId: string, userId: string, currency: string, defaultTva: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; title: string; client_id: string | null }) => {
      requireOnline('Créer un devis');
      const { error } = await supabaseBrowser().from('quotes').insert({
        id: input.id,
        tenant_id: tenantId,
        title: input.title,
        client_id: input.client_id,
        currency,
        tva_rate: defaultTva,
        created_by: userId,
      });
      throwIf(error);
      return input.id;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.quotes(tenantId) }),
  });
}

/** Duplique un devis (n'importe quel statut) en brouillon ; la copie est créée par le serveur (RPC). */
export function useDuplicateQuote(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sourceId, title }: { sourceId: string; title: string }) => {
      requireOnline('Dupliquer un devis');
      const newId = crypto.randomUUID();
      const { error } = await supabaseBrowser().rpc('duplicate_quote', { p_source: sourceId, p_new_id: newId, p_title: title });
      throwIf(error);
      return newId;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.quotes(tenantId) }),
  });
}

/* ───────────── Mutations optimistes génériques (listes triées avec `id`) ───────────── */
export function useOptimisticList<T extends { id: string }, V>(
  queryKey: readonly unknown[],
  mutationFn: (v: V) => Promise<unknown>,
  apply: (old: T[], v: V) => T[],
  /** Appelée à l'échec, même si l'écran qui a lancé la mutation a été quitté entre-temps (contrairement à `mutate(…, { onError })`). */
  onFail?: (error: unknown) => void,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<T[]>(queryKey);
      qc.setQueryData<T[]>(queryKey, (old = []) => apply(old, v));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx) qc.setQueryData(queryKey, ctx.prev);
      onFail?.(e);
    },
    onSettled: () => qc.invalidateQueries({ queryKey }),
  });
}

const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, 'fr');

/* ───────────── Bibliothèque d'articles ───────────── */
export function useCatalog(tenantId: string, initialData?: CatalogRow[]) {
  return useQuery({
    queryKey: keys.catalog(tenantId),
    queryFn: () =>
      fetchAll<CatalogRow>((from, to) => supabaseBrowser().from('catalog_items').select('*').eq('tenant_id', tenantId).order('label').order('id').range(from, to)),
    ...seed(initialData),
  });
}

export type CatalogInput = { label: string; unit: string; unit_price: number; category: string | null; label_en: string | null };

export function useCreateCatalogItem(tenantId: string) {
  return useOptimisticList<CatalogRow, CatalogInput & { id: string }>(
    keys.catalog(tenantId),
    async (input) => {
      const { error } = await supabaseBrowser().from('catalog_items').insert({ ...input, tenant_id: tenantId });
      throwIf(error);
    },
    (old, v) => {
      const now = new Date().toISOString();
      return [...old, { ...v, tenant_id: tenantId, created_at: now, updated_at: now }].sort(byLabel);
    },
  );
}

export function useUpdateCatalogItem(tenantId: string) {
  return useOptimisticList<CatalogRow, CatalogInput & { id: string }>(
    keys.catalog(tenantId),
    async ({ id, ...patch }) => {
      const { error } = await supabaseBrowser().from('catalog_items').update(patch).eq('id', id);
      throwIf(error);
    },
    (old, { id, ...patch }) => old.map((c) => (c.id === id ? { ...c, ...patch } : c)).sort(byLabel),
  );
}

export function useDeleteCatalogItem(tenantId: string) {
  return useOptimisticList<CatalogRow, string>(
    keys.catalog(tenantId),
    async (id) => {
      const { error } = await supabaseBrowser().from('catalog_items').delete().eq('id', id);
      throwIf(error);
    },
    (old, id) => old.filter((c) => c.id !== id),
  );
}

/* ───────────── Glossaire de traduction de l'entreprise ───────────── */
export function useGlossary(tenantId: string, initialData?: GlossaryRow[]) {
  return useQuery({
    queryKey: keys.glossary(tenantId),
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from('tenant_glossary').select('*').eq('tenant_id', tenantId).order('source');
      throwIf(error);
      return data;
    },
    initialData,
  });
}

export function useCreateGlossaryTerm(tenantId: string) {
  return useOptimisticList<GlossaryRow, { id: string; source: string; target: string }>(
    keys.glossary(tenantId),
    async (v) => {
      const { error } = await supabaseBrowser().from('tenant_glossary').insert({ ...v, tenant_id: tenantId });
      throwIf(error);
    },
    (old, v) => [...old, { ...v, tenant_id: tenantId, lang: 'en' as const, created_at: new Date().toISOString() }].sort((a, b) => a.source.localeCompare(b.source, 'fr')),
  );
}

export function useDeleteGlossaryTerm(tenantId: string) {
  return useOptimisticList<GlossaryRow, string>(
    keys.glossary(tenantId),
    async (id) => {
      const { error } = await supabaseBrowser().from('tenant_glossary').delete().eq('id', id);
      throwIf(error);
    },
    (old, id) => old.filter((g) => g.id !== id),
  );
}

/* ───────────── Traduction d'un devis ───────────── */
export interface LoadedTranslation {
  row: TranslationRow;
  content: TranslationContent;
}

export function useQuoteTranslation(quoteId: string) {
  return useQuery({
    queryKey: keys.translation(quoteId),
    queryFn: async (): Promise<LoadedTranslation | null> => {
      const { data, error } = await supabaseBrowser().from('quote_translations').select('*').eq('quote_id', quoteId).eq('lang', 'en').maybeSingle();
      throwIf(error);
      if (!data) return null;
      const parsed = translationContentSchema.safeParse(data.content);
      return parsed.success ? { row: data, content: parsed.data } : null;
    },
  });
}

/** Crédits de traduction restants (affichage seulement : le serveur décide). */
export function useAiCredits(tenantId: string) {
  return useQuery({
    queryKey: keys.aiCredits(tenantId),
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().rpc('ai_credits', { p_tenant: tenantId });
      throwIf(error);
      return data as { limit: number | null; used: number; remaining: number | null };
    },
    staleTime: 60_000,
  });
}

/* ───────────── Taux de main d'œuvre ───────────── */
const byTrade = (a: { trade: string }, b: { trade: string }) => a.trade.localeCompare(b.trade, 'fr');

export function useLaborRates(tenantId: string, initialData?: LaborRateRow[]) {
  return useQuery({
    queryKey: keys.labor(tenantId),
    queryFn: async () => {
      const { data, error } = await supabaseBrowser().from('labor_rates').select('*').eq('tenant_id', tenantId).order('trade');
      throwIf(error);
      return data;
    },
    initialData,
  });
}

export type LaborRateValues = { trade: string; unit: 'h' | 'j'; rate: number };

export function useCreateLaborRate(tenantId: string) {
  return useOptimisticList<LaborRateRow, LaborRateValues & { id: string }>(
    keys.labor(tenantId),
    async (input) => {
      const { error } = await supabaseBrowser().from('labor_rates').insert({ ...input, tenant_id: tenantId });
      throwIf(error);
    },
    (old, v) => {
      const now = new Date().toISOString();
      return [...old, { ...v, tenant_id: tenantId, created_at: now, updated_at: now }].sort(byTrade);
    },
  );
}

export function useUpdateLaborRate(tenantId: string) {
  return useOptimisticList<LaborRateRow, LaborRateValues & { id: string }>(
    keys.labor(tenantId),
    async ({ id, ...patch }) => {
      const { error } = await supabaseBrowser().from('labor_rates').update(patch).eq('id', id);
      throwIf(error);
    },
    (old, { id, ...patch }) => old.map((r) => (r.id === id ? { ...r, ...patch } : r)).sort(byTrade),
  );
}

export function useDeleteLaborRate(tenantId: string) {
  return useOptimisticList<LaborRateRow, string>(
    keys.labor(tenantId),
    async (id) => {
      const { error } = await supabaseBrowser().from('labor_rates').delete().eq('id', id);
      throwIf(error);
    },
    (old, id) => old.filter((r) => r.id !== id),
  );
}
