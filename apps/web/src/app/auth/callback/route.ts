import { NextResponse, type NextRequest } from 'next/server';
import { safeNextPath } from '@devispro/core/security';
import { supabaseServer } from '@/lib/supabase/server';

/** Cible des liens e-mail (confirmation, réinitialisation) et du retour OAuth. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  // Anti « open redirect » : uniquement un chemin interne (refuse //hôte, /\hôte, schémas, caractères de contrôle)
  const next = safeNextPath(searchParams.get('next'));

  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/login?error=lien_invalide`);
}
