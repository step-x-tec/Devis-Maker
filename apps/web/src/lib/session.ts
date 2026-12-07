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
}

/**
 * Charge l'utilisateur et son entreprise active (une seule fois par requête grâce à `cache`).
 * Redirige vers /login ou /onboarding si nécessaire.
 */
export const getTenantContext = cache(async (): Promise<TenantContext> => {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: memberships }, { data: profile }] = await Promise.all([
    supabase.from('memberships').select('tenant_id, role, created_at').eq('user_id', user.id).order('created_at'),
    supabase.from('profiles').select('display_name').eq('user_id', user.id).maybeSingle(),
  ]);

  if (!memberships || memberships.length === 0) redirect('/onboarding');

  const { data: tenants } = await supabase
    .from('tenants')
    .select('*')
    .in(
      'id',
      memberships.map((m) => m.tenant_id),
    );
  if (!tenants || tenants.length === 0) redirect('/onboarding');

  const wanted = (await cookies()).get(ACTIVE_TENANT_COOKIE)?.value;
  const tenant = tenants.find((t) => t.id === wanted) ?? tenants.find((t) => t.id === memberships[0]!.tenant_id) ?? tenants[0]!;
  const role = memberships.find((m) => m.tenant_id === tenant.id)?.role ?? 'viewer';

  const planExpired = !!tenant.plan_expires_at && new Date(tenant.plan_expires_at) < new Date();
  const plan = (planExpired ? 'free' : tenant.plan_code) as PlanCode;

  return {
    userId: user.id,
    email: user.email ?? '',
    displayName: profile?.display_name ?? null,
    tenant,
    role,
    plan,
    planExpired,
    canWrite: role !== 'viewer' && !tenant.suspended_at,
    canDelete: canDeleteSensitive(role, !!tenant.suspended_at),
    tenants: tenants.map((t) => ({ id: t.id, name: t.name })),
  };
});
