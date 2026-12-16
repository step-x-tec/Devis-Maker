import { ScrollText } from 'lucide-react';
import type { Metadata } from 'next';
import { Badge, Card, PageHeader } from '@devispro/ui';
import { formatRelative } from '@devispro/core';
import { supabaseServer } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Audit' };

export default async function AuditPage() {
  const supabase = await supabaseServer();
  const [log, tenants] = await Promise.all([
    supabase.from('audit_log').select('*').order('id', { ascending: false }).limit(200),
    supabase.from('tenants').select('id, name'),
  ]);
  const names = new Map((tenants.data ?? []).map((t) => [t.id, t.name]));

  return (
    <>
      <PageHeader icon={ScrollText} title="Journal d'audit" description="200 derniers événements. Le journal est en ajout seul : aucune ligne ne peut être modifiée ni supprimée." />
      <Card className="overflow-x-auto p-0 sm:p-0">
        <table className="w-full min-w-[48rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-4 py-3 font-medium">Quand</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Entreprise</th>
              <th className="px-4 py-3 font-medium">Acteur</th>
              <th className="px-4 py-3 font-medium">Détails</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(log.data ?? []).map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-4 py-2.5 text-muted">{formatRelative(r.created_at)}</td>
                <td className="px-4 py-2.5">
                  <Badge tone={r.action.startsWith('admin.') ? 'warning' : r.action.includes('failed') ? 'danger' : 'neutral'}>{r.action}</Badge>
                </td>
                <td className="px-4 py-2.5">{r.tenant_id ? (names.get(r.tenant_id) ?? r.tenant_id.slice(0, 8)) : '—'}</td>
                <td className="px-4 py-2.5 font-mono text-xs text-muted">{r.actor_id ? r.actor_id.slice(0, 8) : '—'}</td>
                <td className="max-w-xs truncate px-4 py-2.5 font-mono text-xs text-muted">{Object.keys(r.meta as object).length ? JSON.stringify(r.meta) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
