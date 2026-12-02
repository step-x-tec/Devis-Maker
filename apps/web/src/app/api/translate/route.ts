import { NextResponse } from 'next/server';
import {
  DEFAULT_GROQ_MODELS,
  GroqError,
  TranslationError,
  groqJson,
  memoryKey,
  sourceHash,
  translateQuote,
  type LlmCall,
  type TranslationSource,
} from '@devispro/core';
import { supabaseServer } from '@/lib/supabase/server';
import { getGroqConfig } from '@/lib/server-env';

export const runtime = 'nodejs';
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ITEMS = 300;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * POST /api/translate  { quoteId, lang: 'en' }
 *
 * Le navigateur n'appelle JAMAIS Groq : la clé reste ici, côté serveur.
 * Toutes les lectures/écritures se font avec l'identité de l'utilisateur (RLS) — pas de clé administrateur.
 * Le crédit est réservé AVANT l'appel (atomique, quota en base) et remboursé si l'appel échoue.
 */
export async function POST(request: Request) {
  // Protection CSRF : un appel venant d'un autre site est refusé
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host;
    } catch {
      /* origine illisible */
    }
    if (originHost !== host) return fail('forbidden', 403);
  }
  if (!request.headers.get('content-type')?.includes('application/json')) return fail('bad_request', 415);
  // Le corps attendu tient en une centaine d'octets : tout le reste est refusé avant d'être lu
  if (Number(request.headers.get('content-length') ?? '0') > 2048) return fail('bad_request', 413);

  const body = (await request.json().catch(() => null)) as { quoteId?: unknown; lang?: unknown } | null;
  if (!body || typeof body.quoteId !== 'string' || !UUID.test(body.quoteId) || body.lang !== 'en') return fail('bad_request', 400);
  const quoteId = body.quoteId;

  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('unauthenticated', 401);

  // Le devis et ses lignes : RLS garantit qu'on ne lit que ceux de ses propres entreprises
  const [quoteRes, itemsRes] = await Promise.all([
    supabase.from('quotes').select('id, tenant_id, title, notes').eq('id', quoteId).maybeSingle(),
    supabase.from('quote_items').select('id, label, unit').eq('quote_id', quoteId).order('position').order('created_at'),
  ]);
  const quote = quoteRes.data;
  if (!quote) return fail('quote_not_found', 404);
  const items = itemsRes.data ?? [];
  if (items.length > MAX_ITEMS) return fail('ai_too_many_items', 422);

  const cfg = getGroqConfig();
  if (!cfg.apiKey) return fail('ai_not_configured', 503);

  // Réservation du crédit (quota mensuel du plan + plafond journalier, vérifiés en base)
  const consumed = await supabase.rpc('ai_consume', { p_tenant: quote.tenant_id, p_kind: 'translate_quote' });
  if (consumed.error) {
    const m = consumed.error.message;
    if (/ai_quota_exceeded/.test(m)) return fail('ai_quota_exceeded', 402);
    if (/ai_daily_cap/.test(m)) return fail('ai_daily_cap', 429);
    return fail('forbidden', 403);
  }
  const token = consumed.data;

  const refund = async () => {
    await supabase.rpc('ai_refund', { p_event: token }).then(
      () => undefined,
      () => undefined,
    );
  };

  try {
    const [catalog, glossary] = await Promise.all([
      supabase.from('catalog_items').select('label, unit, label_en').eq('tenant_id', quote.tenant_id).not('label_en', 'is', null),
      supabase.from('tenant_glossary').select('source, target').eq('tenant_id', quote.tenant_id).eq('lang', 'en'),
    ]);
    const memory = new Map<string, string>();
    for (const c of catalog.data ?? []) if (c.label_en) memory.set(memoryKey(c.label, c.unit), c.label_en);

    const source: TranslationSource = {
      title: quote.title,
      notes: quote.notes,
      items: items.map((i) => ({ id: i.id, label: i.label, unit: i.unit })),
    };

    let modelUsed = '';
    const llm: LlmCall = async (req) => {
      const r = await groqJson(
        { apiKey: cfg.apiKey, models: cfg.models.length > 0 ? cfg.models : DEFAULT_GROQ_MODELS },
        { ...req, reasoningEffort: 'medium', maxCompletionTokens: 8192 },
      );
      modelUsed = r.model;
      return r.data;
    };

    const { content, stats } = await translateQuote(source, { llm, tenantGlossary: glossary.data ?? [], memory, maxItems: MAX_ITEMS });
    const hash = await sourceHash(source);

    // Écriture explicite (pas d'upsert : `tenant_id` n'est volontairement pas modifiable)
    const existing = await supabase.from('quote_translations').select('quote_id').eq('quote_id', quoteId).eq('lang', 'en').maybeSingle();
    const write = existing.data
      ? await supabase
          .from('quote_translations')
          .update({ content, source_hash: hash, reviewed: false, model: modelUsed || null })
          .eq('quote_id', quoteId)
          .eq('lang', 'en')
      : await supabase.from('quote_translations').insert({
          quote_id: quoteId,
          tenant_id: quote.tenant_id,
          lang: 'en',
          content,
          source_hash: hash,
          reviewed: false,
          model: modelUsed || null,
        });
    if (write.error) throw new Error(write.error.message);

    return NextResponse.json({ ok: true, stats, model: modelUsed }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    await refund();
    // Journal serveur : code technique seulement (jamais le contenu du devis ni la clé)
    console.error('[translate] échec', e instanceof GroqError || e instanceof TranslationError ? e.code : 'unknown');
    if (e instanceof TranslationError) return fail(e.code === 'too_many_items' ? 'ai_too_many_items' : 'ai_bad_output', e.code === 'too_many_items' ? 422 : 502);
    if (e instanceof GroqError) {
      if (e.code === 'rate_limited') return fail('ai_rate_limited', 429);
      if (e.code === 'bad_output') return fail('ai_bad_output', 502);
      return fail('ai_unavailable', 503);
    }
    return fail('ai_unavailable', 500);
  }
}
