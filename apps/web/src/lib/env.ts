import { assertPublicSupabaseKey, assertSupabaseUrl } from '@devispro/core/security';

/** Lecture paresseuse des variables publiques : une erreur claire plutôt qu'un écran blanc. */
export function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'Variables manquantes : NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY (voir .env.example).',
    );
  }
  // Défense en profondeur : refuse une clé privilégiée ou une URL non HTTPS, même si la configuration est erronée.
  assertSupabaseUrl(url);
  assertPublicSupabaseKey(anonKey);
  return { url, anonKey };
}

export const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_ENABLED === 'true';
export const SUPPORT_WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? '';
