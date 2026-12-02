import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase/server';

/**
 * Garde d'accès de toutes les pages du back-office :
 *  1. session valide  2. MFA (aal2)  3. présent dans platform_admins (vérifié par la base, pas par l'interface).
 */
export const requireAdmin = cache(async () => {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') redirect('/mfa');

  const { data: isAdmin } = await supabase.rpc('am_i_platform_admin');
  if (!isAdmin) redirect('/forbidden');

  return { userId: user.id, email: user.email ?? '' };
});
