import { assertPublicSupabaseKey, assertSupabaseUrl } from '@devispro/core/security';

export function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('Variables manquantes : NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }
  // Défense en profondeur : refuse une clé privilégiée ou une URL non HTTPS, même si la configuration est erronée.
  assertSupabaseUrl(url);
  assertPublicSupabaseKey(anonKey);
  return { url, anonKey };
}
