import 'server-only';

/** Configuration Groq lue côté serveur uniquement (la clé ne doit jamais atteindre le navigateur). */
export function getGroqConfig(): { apiKey: string; models: string[] } {
  return {
    apiKey: process.env.GROQ_API_KEY ?? '',
    models: (process.env.GROQ_MODELS ?? '')
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean),
  };
}
