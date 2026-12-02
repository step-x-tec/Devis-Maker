import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_GROQ_MODELS, GroqError, buildGroqBody, groqJson, type GroqJsonRequest } from './index';

const req: GroqJsonRequest = {
  system: 'Sys',
  user: 'User',
  schemaName: 'demo',
  schema: { type: 'object', additionalProperties: false, required: ['a'], properties: { a: { type: 'string' } } },
};

const ok = (content: unknown, finish = 'stop') =>
  new Response(JSON.stringify({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) }, finish_reason: finish }], usage: { total_tokens: 12 } }), { status: 200 });
const fail = (status: number, message: string, code?: string, headers?: Record<string, string>) =>
  new Response(JSON.stringify({ error: { message, code } }), { status, headers });

const base = { apiKey: 'gsk_test', sleep: async () => {} };

describe('corps de requête Groq', () => {
  it('gpt-oss : JSON Schema strict, raisonnement maîtrisé, pas de reasoning dans la réponse', () => {
    const b = buildGroqBody('openai/gpt-oss-120b', req) as Record<string, any>;
    expect(b.model).toBe('openai/gpt-oss-120b');
    expect(b.response_format).toEqual({ type: 'json_schema', json_schema: { name: 'demo', strict: true, schema: req.schema } });
    expect(b.reasoning_effort).toBe('medium');
    expect(b.include_reasoning).toBe(false);
    expect(b.max_completion_tokens).toBe(8192);
    expect(b.max_tokens).toBeUndefined(); // ancien nom du paramètre
    expect(b.messages.map((m: any) => m.role)).toEqual(['system', 'user']);
  });
  it('autre modèle : json_object, schéma décrit dans le prompt, pas de paramètres de raisonnement', () => {
    const b = buildGroqBody('some/other-model', req) as Record<string, any>;
    expect(b.response_format).toEqual({ type: 'json_object' });
    expect(b.reasoning_effort).toBeUndefined();
    expect(b.messages[0].content).toContain('JSON Schema');
  });
  it('le modèle par défaut n’est PAS un modèle annoncé comme retiré', () => {
    expect(DEFAULT_GROQ_MODELS[0]).toBe('openai/gpt-oss-120b');
    expect(DEFAULT_GROQ_MODELS).not.toContain('llama-3.3-70b-versatile');
    expect(DEFAULT_GROQ_MODELS).not.toContain('llama-3.1-70b-versatile');
  });
});

describe('groqJson', () => {
  it('succès : envoie la clé en en-tête, renvoie le JSON et le modèle utilisé', async () => {
    const f = vi.fn().mockResolvedValue(ok({ a: 'x' }));
    const r = await groqJson({ ...base, fetch: f }, req);
    expect(r).toMatchObject({ data: { a: 'x' }, model: 'openai/gpt-oss-120b', usage: { total_tokens: 12 } });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer gsk_test' });
  });

  it('modèle retiré (404 / decommissioned) : passe au modèle suivant', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(fail(400, 'The model `openai/gpt-oss-120b` has been decommissioned', 'model_decommissioned'))
      .mockResolvedValueOnce(ok({ a: 'y' }));
    const r = await groqJson({ ...base, fetch: f }, req);
    expect(r.model).toBe('openai/gpt-oss-20b');
    expect(JSON.parse((f.mock.calls[1]![1] as RequestInit).body as string).model).toBe('openai/gpt-oss-20b');
  });

  it('tous les modèles retirés : erreur claire qui renvoie vers la page des retraits', async () => {
    const f = vi.fn().mockImplementation(async () => fail(404, 'model not found', 'model_not_found'));
    await expect(groqJson({ ...base, fetch: f }, req)).rejects.toMatchObject({ code: 'model_unavailable', message: expect.stringContaining('deprecations') });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('clé invalide : erreur « auth », sans nouvelle tentative', async () => {
    const f = vi.fn().mockResolvedValue(fail(401, 'Invalid API Key', 'invalid_api_key'));
    await expect(groqJson({ ...base, fetch: f }, req)).rejects.toMatchObject({ code: 'auth' });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('absence de clé : erreur immédiate, aucun appel réseau', async () => {
    const f = vi.fn();
    await expect(groqJson({ apiKey: '', fetch: f }, req)).rejects.toMatchObject({ code: 'auth' });
    expect(f).not.toHaveBeenCalled();
  });

  it('limite de débit 429 : attend (Retry-After) puis réessaie', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const f = vi
      .fn()
      .mockResolvedValueOnce(fail(429, 'Rate limit reached', 'rate_limit_exceeded', { 'retry-after': '2' }))
      .mockResolvedValueOnce(ok({ a: 'z' }));
    const r = await groqJson({ ...base, sleep, fetch: f }, req);
    expect(r.data).toEqual({ a: 'z' });
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it('429 persistant : erreur « rate_limited » après les tentatives', async () => {
    const f = vi.fn().mockImplementation(async () => fail(429, 'Rate limit reached'));
    await expect(groqJson({ ...base, fetch: f, maxRetries: 2 }, req)).rejects.toMatchObject({ code: 'rate_limited' });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('erreur serveur passagère : une nouvelle tentative suffit', async () => {
    const f = vi.fn().mockResolvedValueOnce(fail(503, 'Service unavailable')).mockResolvedValueOnce(ok({ a: 'ok' }));
    const r = await groqJson({ ...base, fetch: f }, req);
    expect(r.data).toEqual({ a: 'ok' });
  });

  it('JSON hors schéma (400) : une nouvelle tentative, puis « bad_output »', async () => {
    const f = vi.fn().mockImplementation(async () => fail(400, 'Generated JSON does not match the expected schema. Please adjust your prompt.'));
    await expect(groqJson({ ...base, fetch: f }, req)).rejects.toMatchObject({ code: 'bad_output' });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('réponse tronquée, vide ou illisible : « bad_output »', async () => {
    await expect(groqJson({ ...base, fetch: async () => ok({ a: 'x' }, 'length') }, req)).rejects.toMatchObject({ code: 'bad_output' });
    await expect(groqJson({ ...base, fetch: async () => ok('') }, req)).rejects.toMatchObject({ code: 'bad_output' });
    await expect(groqJson({ ...base, fetch: async () => ok('pas du json') }, req)).rejects.toMatchObject({ code: 'bad_output' });
  });

  it('tolère un JSON entouré de balises markdown', async () => {
    const r = await groqJson({ ...base, fetch: async () => ok('```json\n{"a":"md"}\n```') }, req);
    expect(r.data).toEqual({ a: 'md' });
  });

  it('coupure réseau : erreur « network »', async () => {
    const f = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(groqJson({ ...base, fetch: f }, req)).rejects.toMatchObject({ code: 'network' });
  });

  it('délai dépassé : erreur « timeout »', async () => {
    const f = vi.fn().mockImplementation((_u: string, init: RequestInit) => new Promise((_, reject) => {
      init.signal!.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }));
    await expect(groqJson({ ...base, fetch: f, timeoutMs: 10 }, req)).rejects.toBeInstanceOf(GroqError);
    await expect(groqJson({ ...base, fetch: f, timeoutMs: 10 }, req)).rejects.toMatchObject({ code: 'timeout' });
  });
});
