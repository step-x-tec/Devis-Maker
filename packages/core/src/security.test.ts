import { describe, expect, it } from 'vitest';
import {
  assertPublicSupabaseKey,
  assertSupabaseUrl,
  buildCsp,
  findUnsafePublicEnv,
  generateNonce,
  inspectSupabaseKey,
  matchesPath,
  safeNextPath,
} from './security';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (role: string) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: 'supabase', role })}.signature_value_abc`;

describe('clés Supabase', () => {
  it('reconnaît anon, service_role et les nouveaux formats', () => {
    expect(inspectSupabaseKey(jwt('anon'))).toBe('anon');
    expect(inspectSupabaseKey(jwt('service_role'))).toBe('service_role');
    expect(inspectSupabaseKey('sb_publishable_abc')).toBe('publishable');
    expect(inspectSupabaseKey('sb_secret_abc')).toBe('secret');
    expect(inspectSupabaseKey('dummy-anon-key-for-ci')).toBe('unknown');
    expect(inspectSupabaseKey('a.b.c')).toBe('unknown');
  });
  it('refuse une clé privilégiée à la place de la clé publique', () => {
    expect(() => assertPublicSupabaseKey(jwt('service_role'))).toThrow(/SÉCURITÉ/);
    expect(() => assertPublicSupabaseKey('sb_secret_xyz')).toThrow(/SÉCURITÉ/);
    expect(() => assertPublicSupabaseKey(` ${jwt('service_role')} `)).toThrow(/SÉCURITÉ/);
    expect(() => assertPublicSupabaseKey(jwt('anon'))).not.toThrow();
    expect(() => assertPublicSupabaseKey('sb_publishable_xyz')).not.toThrow();
  });
  it("exige HTTPS (HTTP seulement vers l'ordinateur local) et aucun identifiant", () => {
    expect(assertSupabaseUrl('https://abc.supabase.co').host).toBe('abc.supabase.co');
    expect(assertSupabaseUrl('http://127.0.0.1:54321').port).toBe('54321');
    expect(() => assertSupabaseUrl('http://abc.supabase.co')).toThrow(/https/);
    expect(() => assertSupabaseUrl('https://user:pw@abc.supabase.co')).toThrow(/identifiant/);
    expect(() => assertSupabaseUrl('pas une url')).toThrow(/valide/);
  });
});

describe('variables NEXT_PUBLIC_ dangereuses', () => {
  it('accepte la configuration normale', () => {
    expect(
      findUnsafePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt('anon'),
        NEXT_PUBLIC_GOOGLE_ENABLED: 'true',
        NEXT_PUBLIC_SUPPORT_WHATSAPP: '22890000000',
        GROQ_API_KEY: 'gsk_' + 'a'.repeat(40), // variable serveur : hors périmètre
      }),
    ).toEqual([]);
  });
  it('détecte une clé privilégiée, un secret ou un nom suspect', () => {
    expect(findUnsafePublicEnv({ NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt('service_role') })).toHaveLength(1);
    expect(findUnsafePublicEnv({ NEXT_PUBLIC_GROQ_API_KEY: 'gsk_' + 'a'.repeat(40) }).length).toBeGreaterThanOrEqual(2);
    expect(findUnsafePublicEnv({ NEXT_PUBLIC_SERVICE_ROLE: 'x' })).toHaveLength(1);
    expect(findUnsafePublicEnv({ NEXT_PUBLIC_STRIPE_KEY: 'x' })).toHaveLength(1);
    expect(findUnsafePublicEnv({ NEXT_PUBLIC_FOO: 'sb_secret_abc' }).length).toBeGreaterThanOrEqual(1);
  });
});

describe('CSP', () => {
  it("n'autorise pas 'unsafe-inline' pour les scripts et n'autorise que le projet Supabase", () => {
    const csp = buildCsp({ nonce: 'N0nce', supabaseHost: 'abc.supabase.co' });
    const script = csp.split('; ').find((d) => d.startsWith('script-src'))!;
    expect(script).toContain("'nonce-N0nce'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain('unsafe-inline');
    expect(script).not.toContain('unsafe-eval');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain('connect-src \'self\' https://abc.supabase.co wss://abc.supabase.co');
    expect(csp).toContain('upgrade-insecure-requests');
  });
  it("autorise 'unsafe-eval' uniquement en développement", () => {
    expect(buildCsp({ nonce: 'x', supabaseHost: 'h', development: true })).toContain("'unsafe-eval'");
  });
  it('génère des nonces différents à chaque appel', () => {
    const a = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(generateNonce()).not.toBe(a);
  });
});

describe('chemins', () => {
  it('matchesPath : exact ou sous-chemin, jamais un simple préfixe de texte', () => {
    const open = ['/login', '/auth', '/_next'];
    expect(matchesPath('/login', open)).toBe(true);
    expect(matchesPath('/auth/callback', open)).toBe(true);
    expect(matchesPath('/loginx', open)).toBe(false);
    expect(matchesPath('/authority', open)).toBe(false);
    expect(matchesPath('/_next/static/a.js', open)).toBe(true);
  });
  it('safeNextPath : refuse tout ce qui sort du site', () => {
    expect(safeNextPath('/devis/123?x=1')).toBe('/devis/123?x=1');
    for (const bad of ['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '/a\nb', '', null, undefined, 'devis'])
      expect(safeNextPath(bad as string)).toBe('/dashboard');
    expect(safeNextPath('//x', '/home')).toBe('/home');
  });
});
