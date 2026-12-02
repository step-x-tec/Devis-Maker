import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { Database } from '@devispro/db';
import { getSupabaseEnv } from '../env';

/** Client serveur lié aux cookies de la requête (RLS appliqué avec l'identité de l'utilisateur). */
export async function supabaseServer() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();
  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) cookieStore.set(name, value, options);
        } catch {
          // Appelé depuis un Server Component : l'écriture est faite par le middleware.
        }
      },
    },
  });
}
