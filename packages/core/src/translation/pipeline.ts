import { z } from 'zod';
import { relevantGlossary, type GlossaryEntry } from './glossary';
import {
  TRANSLATION_JSON_SCHEMA,
  buildSystemPrompt,
  buildUserMessage,
  type EntryKind,
  type PromptEntry,
} from './prompt';
import { memoryKey, type TranslationSource } from './text';
import { translateUnit } from './units';
import { checkTranslation, type TranslationFlag } from './validate';

export type { TranslationSource } from './text';

/** Contenu stocké dans `quote_translations.content`. */
export const translationContentSchema = z.object({
  title: z.string().max(400),
  notes: z.string().max(8000).nullable(),
  title_flag: z.enum(['empty', 'digits', 'untranslated', 'length']).optional(),
  notes_flag: z.enum(['empty', 'digits', 'untranslated', 'length']).optional(),
  items: z.array(
    z.object({
      id: z.string(),
      label: z.string().max(600),
      unit: z.string().max(40),
      flag: z.enum(['empty', 'digits', 'untranslated', 'length']).optional(),
      from: z.enum(['memory', 'model', 'manual']).optional(),
    }),
  ),
});
export type TranslationContent = z.infer<typeof translationContentSchema>;

const llmResponseSchema = z.object({ items: z.array(z.object({ i: z.number().int(), text: z.string() })) });

export interface LlmRequest {
  system: string;
  user: string;
  schemaName: string;
  schema: object;
}
export type LlmCall = (req: LlmRequest) => Promise<unknown>;

export class TranslationError extends Error {
  constructor(
    readonly code: 'bad_output' | 'too_many_items' | 'nothing_to_translate',
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'TranslationError';
  }
}

export interface TranslateOptions {
  llm: LlmCall;
  tenantGlossary?: readonly GlossaryEntry[];
  /** memoryKey(label, unit) → désignation anglaise déjà validée (bibliothèque d'articles). */
  memory?: ReadonlyMap<string, string>;
  /** Nombre d'entrées par appel au modèle. */
  chunkSize?: number;
  maxItems?: number;
  concurrency?: number;
}

export interface TranslateResult {
  content: TranslationContent;
  stats: { calls: number; fromMemory: number; fromModel: number; retried: number; flagged: number };
}

interface Entry {
  i: number;
  kind: EntryKind;
  source: string;
  unit?: string;
  slot: { type: 'title' } | { type: 'notes' } | { type: 'item'; index: number };
}

/** Nettoyage déterministe de la sortie du modèle (jamais de modification des chiffres). */
export function postProcess(kind: EntryKind, source: string, text: string): string {
  let t = text.replace(/\r\n/g, '\n');
  t = kind === 'conditions' ? t.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trimEnd()).join('\n').trim() : t.replace(/\s+/g, ' ').trim();
  t = t.replace(/(\d)\s+%/g, '$1%');
  if (kind !== 'conditions') {
    if (!source.trim().endsWith('.')) t = t.replace(/\.+$/, '');
    t = t.replace(/^(\p{Ll})/u, (c) => c.toUpperCase());
  }
  return t;
}

async function pool<T, R>(items: readonly T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    for (;;) {
      const at = next++;
      if (at >= items.length) return;
      out[at] = await fn(items[at]!);
    }
  });
  await Promise.all(workers);
  return out;
}

export async function translateQuote(source: TranslationSource, opts: TranslateOptions): Promise<TranslateResult> {
  const chunkSize = Math.max(5, opts.chunkSize ?? 40);
  const maxItems = opts.maxItems ?? 300;
  const concurrency = Math.max(1, opts.concurrency ?? 3);
  if (source.items.length > maxItems) throw new TranslationError('too_many_items', `Plus de ${maxItems} lignes`);

  const stats = { calls: 0, fromMemory: 0, fromModel: 0, retried: 0, flagged: 0 };

  // 1. Qu'est-ce qui doit réellement passer par le modèle ?
  const entries: Entry[] = [];
  const itemOut: Array<{ label: string; from: 'memory' | 'model' }> = new Array(source.items.length);
  const push = (e: Omit<Entry, 'i'>) => entries.push({ ...e, i: entries.length });

  if (source.title.trim()) push({ kind: 'title', source: source.title, slot: { type: 'title' } });
  if (source.notes && source.notes.trim()) push({ kind: 'conditions', source: source.notes, slot: { type: 'notes' } });
  source.items.forEach((it, index) => {
    const remembered = opts.memory?.get(memoryKey(it.label, it.unit));
    if (remembered) {
      itemOut[index] = { label: remembered, from: 'memory' };
      stats.fromMemory += 1;
    } else {
      push({ kind: 'line', source: it.label, unit: it.unit, slot: { type: 'item', index } });
    }
  });
  if (entries.length === 0 && stats.fromMemory === 0) throw new TranslationError('nothing_to_translate');

  // 2. Glossaire pertinent (uniquement les termes présents dans le texte)
  const glossary = relevantGlossary(
    [source.title, source.notes ?? '', ...source.items.filter((_, k) => !itemOut[k]).map((i) => i.label)],
    opts.tenantGlossary ?? [],
  );
  const system = buildSystemPrompt(glossary);

  const run = async (batch: PromptEntry[]): Promise<Map<number, string>> => {
    stats.calls += 1;
    const raw = await opts.llm({
      system,
      user: buildUserMessage(batch),
      schemaName: 'devis_translation',
      schema: TRANSLATION_JSON_SCHEMA,
    });
    const parsed = llmResponseSchema.safeParse(raw);
    if (!parsed.success) throw new TranslationError('bad_output', 'Réponse du modèle illisible');
    const wanted = new Set(batch.map((b) => b.i));
    const out = new Map<number, string>();
    for (const r of parsed.data.items) if (wanted.has(r.i)) out.set(r.i, r.text);
    return out;
  };

  const toPrompt = (e: Entry): PromptEntry => ({ i: e.i, kind: e.kind, text: e.source, ...(e.unit ? { unit: e.unit } : {}) });
  const chunks: PromptEntry[][] = [];
  for (let k = 0; k < entries.length; k += chunkSize) chunks.push(entries.slice(k, k + chunkSize).map(toPrompt));

  // 3. Première passe (en parallèle, 3 appels maximum à la fois)
  const results = new Map<number, string>();
  for (const part of await pool(chunks, concurrency, run)) for (const [i, t] of part) results.set(i, t);

  // 4. Contrôles automatiques, puis UNE seconde tentative ciblée sur les entrées douteuses
  const evaluate = (e: Entry, text: string | undefined) => {
    const processed = postProcess(e.kind, e.source, text ?? '');
    return { text: processed, flag: checkTranslation(e.source, processed) };
  };
  const first = new Map(entries.map((e) => [e.i, evaluate(e, results.get(e.i))]));
  const doubtful = entries.filter((e) => first.get(e.i)!.flag !== null);

  const retried = new Map<number, string>();
  if (doubtful.length > 0) {
    stats.retried = doubtful.length;
    const retryChunks: PromptEntry[][] = [];
    for (let k = 0; k < doubtful.length; k += chunkSize) {
      retryChunks.push(
        doubtful.slice(k, k + chunkSize).map((e) => ({
          ...toPrompt(e),
          previous: first.get(e.i)!.text,
          problem: FLAG_PROMPT[first.get(e.i)!.flag!],
        })),
      );
    }
    try {
      for (const part of await pool(retryChunks, concurrency, run)) for (const [i, t] of part) retried.set(i, t);
    } catch {
      // La première passe suffit : les entrées douteuses resteront signalées « à vérifier ».
    }
  }

  // 5. Choix final : la seconde tentative si elle est propre, sinon la meilleure des deux, signalée
  const final = new Map<number, { text: string; flag: TranslationFlag | null }>();
  for (const e of entries) {
    const a = first.get(e.i)!;
    if (a.flag === null) {
      final.set(e.i, a);
      continue;
    }
    const b = evaluate(e, retried.get(e.i));
    if (b.flag === null) final.set(e.i, b);
    else final.set(e.i, a.text ? a : b);
  }

  // 6. Assemblage
  const content: TranslationContent = { title: source.title, notes: source.notes, items: [] };
  for (const e of entries) {
    const r = final.get(e.i)!;
    if (r.flag) stats.flagged += 1;
    if (e.slot.type === 'title') {
      content.title = r.text || source.title;
      if (r.flag) content.title_flag = r.flag;
    } else if (e.slot.type === 'notes') {
      content.notes = r.text || source.notes;
      if (r.flag) content.notes_flag = r.flag;
    } else {
      itemOut[e.slot.index] = { label: r.text || source.items[e.slot.index]!.label, from: 'model' };
    }
  }
  if (!source.notes || !source.notes.trim()) content.notes = null;

  const flagByItem = new Map<number, TranslationFlag>();
  for (const e of entries) {
    const r = final.get(e.i)!;
    if (e.slot.type === 'item' && r.flag) flagByItem.set(e.slot.index, r.flag);
  }
  content.items = source.items.map((it, index) => {
    const out = itemOut[index]!;
    if (out.from === 'model') stats.fromModel += 1;
    return {
      id: it.id,
      label: out.label,
      unit: translateUnit(it.unit),
      from: out.from,
      ...(flagByItem.has(index) ? { flag: flagByItem.get(index)! } : {}),
    };
  });

  return { content, stats };
}

const FLAG_PROMPT: Record<TranslationFlag, string> = {
  empty: 'No translation was returned for this entry.',
  digits: 'The numbers in the translation differ from the source. Keep every number exactly (only decimal comma to point, space thousands separator to comma).',
  untranslated: 'The text is still partly French or was copied unchanged. Translate it fully into English.',
  length: 'The length is abnormal compared with the source. Translate faithfully, without adding or dropping information.',
};
