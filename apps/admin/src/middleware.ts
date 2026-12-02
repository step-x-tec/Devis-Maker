import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { Database } from '@devispro/db';
import { buildCsp, generateNonce, matchesPath } from '@devispro/core/security';
import { getSupabaseEnv } from '@/lib/env';

const OPEN = ['/login', '/favicon.ico'];
const isProd = process.env.NODE_ENV === 'production';

const hardenCookie = (options: CookieOptions): CookieOptions => ({
  ...options,
  path: options.path ?? '/',
  sameSite: options.sameSite ?? 'lax',
  secure: isProd ? true : options.secure,
});

/**
 * Back-office : CSP à nonce, session valide OBLIGATOIRE, et niveau MFA aal2 obligatoire (sauf pour /mfa).
 * Ce n'est que l'ergonomie : les RPC SQL refusent de toute façon un appel sans aal2 (private.is_platform_admin).
 */
export async function middleware(request: NextRequest) {
  let env: { url: string; anonKey: string };
  try {
    env = getSupabaseEnv();
  } catch {
    console.error('[middleware] configuration Supabase invalide ou absente');
    return new NextResponse('Configuration serveur invalide.', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }

  const nonce = generateNonce();
  const csp = buildCsp({ nonce, supabaseHost: new URL(env.url).host, development: !isProd });
  const pass = () => {
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    const res = NextResponse.next({ request: { headers } });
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

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  const go = (to: string) => {
    const u = request.nextUrl.clone();
    u.pathname = to;
    u.search = '';
    const res = NextResponse.redirect(u);
    res.headers.set('Content-Security-Policy', csp);
    return res;
  };

  if (!user) return matchesPath(path, OPEN) ? response : go('/login');
  if (path === '/login') return go('/dashboard');

  if (path !== '/mfa' && !matchesPath(path, OPEN)) {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel !== 'aal2') return go('/mfa');
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
