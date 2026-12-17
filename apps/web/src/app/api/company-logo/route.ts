import { supabaseServer } from '@/lib/supabase/server';

export const runtime = 'nodejs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Même liste que la validation du logo (jamais de SVG : il pourrait embarquer du script)
const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; sandbox",
} as const;

const missing = () => new Response(null, { status: 404, headers: { ...SECURITY, 'Cache-Control': 'private, max-age=60' } });

/**
 * GET /api/company-logo?t=<entreprise>&v=<version>
 *
 * Sert le logo de l'entreprise en image binaire, avec l'identité de l'utilisateur (la RLS limite la lecture aux membres).
 * Le middleware refuse déjà les visiteurs sans session (401). `v` (date de mise à jour) change dès que le logo change :
 * l'image peut donc rester longtemps dans le cache du navigateur, mais jamais dans un cache partagé (`private`).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const tenantId = params.get('t') ?? '';
  if (!UUID.test(tenantId)) return missing();

  const supabase = await supabaseServer();
  const { data } = await supabase.from('company_profiles').select('logo').eq('tenant_id', tenantId).maybeSingle();
  const match = data?.logo ? DATA_URL.exec(data.logo) : null;
  if (!match) return missing();

  const body = Buffer.from(match[2]!, 'base64');
  return new Response(body, {
    headers: {
      ...SECURITY,
      'Content-Type': match[1]!,
      'Content-Length': String(body.length),
      'Cache-Control': params.get('v') ? 'private, max-age=31536000, immutable' : 'private, max-age=60',
    },
  });
}
