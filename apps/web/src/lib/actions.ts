'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { ACTIVE_TENANT_COOKIE } from './session';
import { supabaseServer } from './supabase/server';

/** Change d'entreprise active. On vérifie l'appartenance (RLS) avant d'écrire le cookie. */
export async function setActiveTenant(tenantId: string): Promise<void> {
  const supabase = await supabaseServer();
  const { data } = await supabase.from('tenants').select('id').eq('id', tenantId).maybeSingle();
  if (!data) return;
  (await cookies()).set(ACTIVE_TENANT_COOKIE, tenantId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath('/', 'layout');
}
