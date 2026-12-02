import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@devispro/db';
import { getSupabaseEnv } from '../env';

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Client navigateur (clé `anon`, publique par conception — la sécurité vient de RLS). Singleton. */
export function supabaseBrowser() {
  if (!client) {
    const { url, anonKey } = getSupabaseEnv();
    client = createBrowserClient<Database>(url, anonKey);
  }
  return client;
}
