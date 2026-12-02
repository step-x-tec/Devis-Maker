/**
 * Client Groq (API compatible OpenAI) — sans dépendance, testable : `fetch` et `sleep` sont injectables.
 *
 * Pourquoi ce fichier existe : Groq retire régulièrement ses modèles (ex. `llama-3.3-70b-versatile`,
 * arrêt annoncé le 16/08/2026 → remplaçant officiel `openai/gpt-oss-120b`). Un nom de modèle écrit en dur
 * finit toujours par casser. Ici :
 *   - une LISTE de modèles est essayée dans l'ordre ; un modèle retiré (404 / « decommissioned ») passe au suivant ;
 *   - les modèles se changent par variable d'environnement (GROQ_MODELS), sans redéploiement de code ;
 *   - les erreurs sont classées (clé invalide, quota, panne…) pour afficher un message utile à l'utilisateur.
 *
 * Références : https://console.groq.com/docs/models · /docs/deprecations · /docs/structured-outputs · /docs/reasoning
 * ⚠ Ce client doit tourner côté SERVEUR : la clé API ne doit jamais atteindre le navigateur.
 */

export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

/** Ordre d'essai par défaut. Vérifier https://console.groq.com/docs/models avant de modifier. */
export const DEFAULT_GROQ_MODELS: readonly string[] = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];

/** Modèles « gpt-oss » : JSON Schema strict + paramètres de raisonnement pris en charge. */
const isGptOss = (model: string) => /^openai\/gpt-oss-(120b|20b)$/.test(model);

export type GroqErrorCode =
  | 'auth'
  | 'model_unavailable'
  | 'rate_limited'
  | 'bad_request'
  | 'server'
  | 'timeout'
  | 'network'
  | 'bad_output';

export class GroqError extends Error {
  constructor(
    readonly code: GroqErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GroqError';
  }
}

export interface GroqConfig {
  apiKey: string;
  /** Modèles essayés dans l'ordre. */
  models?: readonly string[];
  baseUrl?: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  /** Nouvelles tentatives sur 429 / erreurs serveur (par modèle). */
  maxRetries?: number;
}

export interface GroqJsonRequest {
  system: string;
  user: string;
  schemaName: string;
  schema: object;
  maxCompletionTokens?: number;
  reasoningEffort?: 'low' | 'medium' | 'high';
  temperature?: number;
}

export interface GroqJsonResult {
  data: unknown;
  model: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
}

/** Corps de requête pour un modèle donné (exporté pour les tests). */
export function buildGroqBody(model: string, req: GroqJsonRequest): Record<string, unknown> {
  const base: Record<string, unknown> = {
    model,
    temperature: req.temperature ?? 0.2,
    max_completion_tokens: req.maxCompletionTokens ?? 8192,
  };
  if (isGptOss(model)) {
    return {
      ...base,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
      response_format: { type: 'json_schema', json_schema: { name: req.schemaName, strict: true, schema: req.schema } },
      reasoning_effort: req.reasoningEffort ?? 'medium',
      include_reasoning: false,
    };
  }
  // Autres modèles : mode « json_object » (JSON valide, forme non garantie) → le schéma est décrit dans le prompt
  return {
    ...base,
    messages: [
      { role: 'system', content: `${req.system}\n\nReturn ONLY a JSON object that matches this JSON Schema:\n${JSON.stringify(req.schema)}` },
      { role: 'user', content: req.user },
    ],
    response_format: { type: 'json_object' },
  };
}

interface ApiErrorBody {
  error?: { message?: string; code?: string; type?: string };
}

const MODEL_GONE = /decommission|no longer supported|model_not_found|does not exist|not found|deprecated/i;
const SCHEMA_MISS = /does not match the expected schema|json_validate_failed|failed to generate json/i;

function classify(status: number, body: ApiErrorBody): GroqError {
  const msg = body.error?.message ?? `Erreur Groq HTTP ${status}`;
  const code = body.error?.code ?? '';
  if (status === 401 || status === 403) return new GroqError('auth', msg, status);
  if (status === 404 || MODEL_GONE.test(code) || (status === 400 && MODEL_GONE.test(msg))) return new GroqError('model_unavailable', msg, status);
  if (status === 429) return new GroqError('rate_limited', msg, status);
  if (status === 400 && (SCHEMA_MISS.test(msg) || SCHEMA_MISS.test(code))) return new GroqError('bad_output', msg, status);
  if (status >= 500) return new GroqError('server', msg, status);
  return new GroqError('bad_request', msg, status);
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function parseJsonContent(content: string): unknown {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new GroqError('bad_output', 'Réponse JSON illisible');
  }
}

export async function groqJson(config: GroqConfig, req: GroqJsonRequest): Promise<GroqJsonResult> {
  if (!config.apiKey) throw new GroqError('auth', 'Clé API Groq absente');
  const models = config.models && config.models.length > 0 ? config.models : DEFAULT_GROQ_MODELS;
  const doFetch = config.fetch ?? fetch;
  const sleep = config.sleep ?? defaultSleep;
  const maxRetries = config.maxRetries ?? 2;
  const timeoutMs = config.timeoutMs ?? 60_000;
  const url = `${config.baseUrl ?? GROQ_BASE_URL}/chat/completions`;

  let lastUnavailable: GroqError | null = null;

  for (const model of models) {
    let attempt = 0;
    for (;;) {
      attempt += 1;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        let res: Response;
        try {
          res = await doFetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
            body: JSON.stringify(buildGroqBody(model, req)),
            signal: controller.signal,
          });
        } catch (e) {
          const aborted = e instanceof Error && e.name === 'AbortError';
          throw new GroqError(aborted ? 'timeout' : 'network', aborted ? 'Délai dépassé' : 'Connexion à Groq impossible');
        }

        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as ApiErrorBody;
          const err = classify(res.status, body);
          if (err.code === 'rate_limited' && attempt <= maxRetries) {
            const retryAfter = Number(res.headers.get('retry-after'));
            await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 8) * 1000 : 1500 * attempt);
            continue;
          }
          throw err;
        }

        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string | null }; finish_reason?: string }>;
          usage?: GroqJsonResult['usage'];
        };
        const choice = json.choices?.[0];
        if (choice?.finish_reason === 'length') throw new GroqError('bad_output', 'Réponse tronquée (limite de longueur atteinte)');
        const content = choice?.message?.content;
        if (!content) throw new GroqError('bad_output', 'Réponse vide');
        return { data: parseJsonContent(content), model, usage: json.usage };
      } catch (e) {
        const err = e instanceof GroqError ? e : new GroqError('network', 'Erreur inattendue');
        // Modèle retiré : on passe au suivant de la liste
        if (err.code === 'model_unavailable') {
          lastUnavailable = err;
          break;
        }
        // Panne passagère ou JSON hors schéma : une seule nouvelle tentative sur le même modèle
        if ((err.code === 'server' || err.code === 'network' || err.code === 'bad_output') && attempt <= 1) {
          await sleep(800);
          continue;
        }
        throw err;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new GroqError(
    'model_unavailable',
    `Aucun modèle Groq disponible (${models.join(', ')}). Vérifiez https://console.groq.com/docs/deprecations. ${lastUnavailable?.message ?? ''}`.trim(),
    lastUnavailable?.status,
  );
}
