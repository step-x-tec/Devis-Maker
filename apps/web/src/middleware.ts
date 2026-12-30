import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { Database } from '@devispro/db';
import { buildCsp, generateNonce, matchesPath } from '@devispro/core/security';
import { getSupabaseEnv } from '@/lib/env';

const PUBLIC_PATHS = ['/login', '/signup', '/forgot-password', '/auth', '/favicon.ico', '/manifest.webmanifest', '/manifest.json', '/sw.js', '/offline.html', '/prix'];

/**
 * Le back-office est une AUTRE application (domaine séparé) : ici `/admin` n'existe pas. On répond « introuvable » tout de suite,
 * connecté ou non, plutôt que de renvoyer vers /login (ce qui laisserait croire qu'une page d'administration existe sur ce domaine).
 */
const NO_ADMIN_PATHS = ['/admin'];

const isProd = process.env.NODE_ENV === 'production';

/** Cookies de session : `Secure` en production, `SameSite=Lax` par défaut (le navigateur Supabase doit pouvoir les lire : pas de HttpOnly). */
const hardenCookie = (options: CookieOptions): CookieOptions => ({
  ...options,
  path: options.path ?? '/',
  sameSite: options.sameSite ?? 'lax',
  secure: isProd ? true : options.secure,
});

/**
 * 1. Pose une CSP à nonce (aucun script inline non autorisé n'est exécuté).
 * 2. Rafraîchit la session (cookies) à chaque requête — sans ça les utilisateurs sont déconnectés au hasard.
 * 3. Redirige les visiteurs non connectés vers /login (la vraie protection reste RLS : ceci n'est que l'ergonomie).
 */
export async function middleware(request: NextRequest) {
  if (matchesPath(request.nextUrl.pathname, NO_ADMIN_PATHS)) {
    return new NextResponse('Page introuvable.', { status: 404, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
  }

  let env: { url: string; anonKey: string };
  try {
    env = getSupabaseEnv();
  } catch {
    // Message volontairement générique côté visiteur ; le détail est dans les journaux du serveur.
    console.error('[middleware] configuration Supabase invalide ou absente');
    return new NextResponse('Configuration serveur invalide.', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }

  const nonce = generateNonce();
  const csp = buildCsp({ nonce, supabaseHost: new URL(env.url).host, development: !isProd });

  /** Transmet la requête à Next avec le nonce (lu par le framework dans l'en-tête CSP de la requête). */
  const pass = () => {
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set('Content-Security-Policy', csp);
    return res;
  };
  const withCsp = (res: NextResponse) => {
    res.headers.set('Content-Security-Policy', csp);
    return res;
  };

  let response = pass();

  const supabase = createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = pass();
        for (const { name, value, options } of list) response.cookies.set(name, value, hardenCookie(options));
      },
    },
  });

  // getClaims() vérifie la signature du jeton avec les clés publiques du projet (mises en cache) : aucun aller-retour réseau
  // quand la session est valide, et le jeton est rafraîchi s'il est expiré. Un compte supprimé ou déconnecté ailleurs reste
  // donc reconnu jusqu'à l'expiration du jeton (au plus 1 h) ; la base (RLS) refuse de toute façon ce qui ne lui appartient pas.
  // getSession() ne vérifie rien : ne jamais s'y fier côté serveur.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;

  const path = request.nextUrl.pathname;

  // Les routes d'API répondent en JSON (une redirection HTML vers /login n'aurait aucun sens pour un appel fetch)
  if (!user && path.startsWith('/api/')) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }

  if (!user && !matchesPath(path, PUBLIC_PATHS)) {
    const login = request.nextUrl.clone();
    login.pathname = '/login';
    login.search = path === '/' ? '' : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return withCsp(NextResponse.redirect(login));
  }

  if (user && (path === '/login' || path === '/signup')) {
    const dash = request.nextUrl.clone();
    dash.pathname = '/dashboard';
    dash.search = '';
    return withCsp(NextResponse.redirect(dash));
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
