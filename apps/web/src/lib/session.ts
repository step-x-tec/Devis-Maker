import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { canDeleteSensitive, type PlanCode, type TenantRole } from '@devispro/core';
import type { Row } from '@devispro/db';
import { supabaseServer } from './supabase/server';

export const ACTIVE_TENANT_COOKIE = 'dp_tenant';

export interface TenantContext {
  userId: string;
  email: string;
  displayName: string | null;
  tenant: Row<'tenants'>;
  role: TenantRole;
  /** Plan réellement actif (retombe sur « free » si l'abonnement est expiré — comme côté base). */
  plan: PlanCode;
  planExpired: boolean;
  /** Indication d'interface seulement : la base reste l'autorité (RLS + triggers). */
  canWrite: boolean;
  /** Supprimer un encaissement ou un chantier : propriétaire/admin (la base applique la même règle). */
  canDelete: boolean;
  tenants: { id: string; name: string }[];
  /** Empreinte du logo de l'entreprise (date de mise à jour), ou null s'il n'y en a pas. Sert à versionner l'URL de l'image. */
  logoVersion: string | null;
}

/**
 * Charge l'utilisateur et son entreprise active (une seule fois par requête grâce à `cache`).
 * Redirige vers /login ou /onboarding si nécessaire.
 */
export const getTenantContext = cache(async (): Promise<TenantContext> => {
  const supabase = await supabaseServer();
  // Identité : jeton vérifié localement (voir middleware.ts) ; le middleware a déjà écarté les visiteurs non connectés.
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) redirect('/login');
  const user = { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : '' };

  const wanted = (await cookies()).get(ACTIVE_TENANT_COOKIE)?.value;
  // Un seul aller-retour : appartenances, profil et entreprise active (cookie) partent ensemble
  const [{ data: memberships }, { data: profile }, wantedRes] = await Promise.all([
    supabase.from('memberships').select('tenant_id, role, created_at').eq('user_id', user.id).order('created_at'),
    supabase.from('profiles').select('display_name').eq('user_id', user.id).maybeSingle(),
    wanted && /^[0-9a-f-]{36}$/i.test(wanted) ? supabase.from('tenants').select('*').eq('id', wanted).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  if (!memberships || memberships.length === 0) redirect('/onboarding');

  // Entreprise du cookie seulement si l'utilisateur en est membre (un administrateur de la plateforme voit toutes les entreprises)
  const wantedOk = wantedRes.data && memberships.some((m) => m.tenant_id === wantedRes.data!.id) ? wantedRes.data : null;
  let tenants: Row<'tenants'>[];
  if (wantedOk && memberships.length === 1) tenants = [wantedOk];
  else {
    const { data } = await supabase
      .from('tenants')
      .select('*')
      .in(
        'id',
        memberships.map((m) => m.tenant_id),
      );
    tenants = data ?? [];
  }
  if (tenants.length === 0) redirect('/onboarding');

  const tenant = tenants.find((t) => t.id === wanted) ?? tenants.find((t) => t.id === memberships[0]!.tenant_id) ?? tenants[0]!;
  const role = memberships.find((m) => m.tenant_id === tenant.id)?.role ?? 'viewer';

  // Le logo (data-URL pouvant atteindre 256 Ko) ne voyage jamais ici : on ne lit que sa date, et seulement s'il existe.
  const { data: logoRow } = await supabase
    .from('company_profiles')
    .select('updated_at')
    .eq('tenant_id', tenant.id)
    .not('logo', 'is', null)
    .maybeSingle();

  const planExpired = !!tenant.plan_expires_at && new Date(tenant.plan_expires_at) < new Date();
  const plan = (planExpired ? 'free' : tenant.plan_code) as PlanCode;

  return {
    userId: user.id,
    email: user.email,
    displayName: profile?.display_name ?? null,
    tenant,
    role,
    plan,
    planExpired,
    canWrite: role !== 'viewer' && !tenant.suspended_at,
    canDelete: canDeleteSensitive(role, !!tenant.suspended_at),
    tenants: tenants.map((t) => ({ id: t.id, name: t.name })),
    logoVersion: logoRow?.updated_at ?? null,
  };
});
