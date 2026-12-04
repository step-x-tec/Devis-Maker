'use client';

import type { Row } from '@devispro/db';
import { throwIf } from './queries';
import { supabaseBrowser } from './supabase/client';

export type CompanyProfileRow = Row<'company_profiles'>;
export type CompanyProfilePatch = Partial<Omit<CompanyProfileRow, 'tenant_id' | 'created_at' | 'updated_at'>>;

/**
 * Enregistre le profil d'impression de l'entreprise. Pas d'`upsert` (tenant_id n'est pas modifiable côté client) :
 * on lit d'abord, puis on met à jour ou on crée. Un UPDATE refusé par la sécurité ne renvoie aucune erreur : on vérifie
 * donc qu'une ligne a bien changé.
 */
export async function saveCompanyProfile(tenantId: string, patch: CompanyProfilePatch): Promise<void> {
  const db = supabaseBrowser();
  const existing = await db.from('company_profiles').select('tenant_id').eq('tenant_id', tenantId).maybeSingle();
  throwIf(existing.error);
  if (existing.data) {
    const { data, error } = await db.from('company_profiles').update(patch).eq('tenant_id', tenantId).select('tenant_id');
    throwIf(error);
    if (!data || data.length === 0) throw new Error("Modification refusée : seuls le propriétaire et les administrateurs peuvent modifier l'impression.");
  } else {
    const { error } = await db.from('company_profiles').insert({ tenant_id: tenantId, ...patch });
    throwIf(error);
  }
}
