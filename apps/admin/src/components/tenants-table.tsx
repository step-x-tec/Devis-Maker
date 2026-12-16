'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, CirclePause, CirclePlay, Layers, Search, X } from 'lucide-react';
import { Badge, Button, Card, Dialog, Field, Input, Select, useToast } from '@devispro/ui';
import { formatDate, friendlyError } from '@devispro/core';
import type { AdminTenantRow } from '@devispro/db';
import { supabaseBrowser } from '@/lib/supabase/client';

type Action = { kind: 'suspend' | 'reinstate' | 'grant'; tenant: AdminTenantRow } | null;

export function TenantsTable({ rows }: { rows: AdminTenantRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const sb = React.useMemo(() => supabaseBrowser(), []);
  const [search, setSearch] = React.useState('');
  const [action, setAction] = React.useState<Action>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const q = search.trim().toLowerCase();
  const visible = q ? rows.filter((r) => r.name.toLowerCase().includes(q) || (r.owner_email ?? '').toLowerCase().includes(q)) : rows;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!action) return;
    const f = new FormData(e.currentTarget);
    const reason = String(f.get('reason') ?? '').trim();
    setError(null);
    setBusy(true);
    let err: { message: string } | null = null;
    if (action.kind === 'grant') {
      ({ error: err } = await sb.rpc('admin_grant_plan', {
        p_tenant: action.tenant.id,
        p_plan: String(f.get('plan')),
        p_days: Number(f.get('days')),
        p_reason: reason,
      }));
    } else {
      ({ error: err } = await sb.rpc('admin_set_tenant_suspended', {
        p_tenant: action.tenant.id,
        p_suspended: action.kind === 'suspend',
        p_reason: reason || undefined,
      }));
    }
    setBusy(false);
    if (err) return setError(friendlyError(err));
    toast.success('Action enregistrée (tracée dans l\'audit).');
    setAction(null);
    router.refresh();
  }

  return (
    <>
      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <Input type="search" placeholder="Rechercher une entreprise ou un e-mail…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" aria-label="Rechercher" />
      </div>

      <Card className="overflow-x-auto p-0 sm:p-0">
        <table className="w-full min-w-[56rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-4 py-3 font-medium">Entreprise</th>
              <th className="px-4 py-3 font-medium">Propriétaire</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 text-right font-medium">Membres</th>
              <th className="px-4 py-3 text-right font-medium">Clients</th>
              <th className="px-4 py-3 text-right font-medium">Devis</th>
              <th className="px-4 py-3 font-medium">Créée</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3">
                  <p className="font-medium">{t.name}</p>
                  {t.suspended_at ? <Badge tone="danger">Suspendue</Badge> : null}
                </td>
                <td className="px-4 py-3 text-muted">{t.owner_email ?? '—'}</td>
                <td className="px-4 py-3">
                  <Badge tone={t.plan_code === 'free' ? 'neutral' : 'brand'}>{t.plan_code}</Badge>
                  {t.plan_expires_at ? <p className="mt-0.5 text-xs text-muted">→ {formatDate(t.plan_expires_at)}</p> : null}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{t.members}</td>
                <td className="px-4 py-3 text-right tabular-nums">{t.clients_count}</td>
                <td className="px-4 py-3 text-right tabular-nums">{t.quotes_count}</td>
                <td className="px-4 py-3 text-muted">{formatDate(t.created_at)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5">
                    <Button icon={Layers} size="sm" variant="secondary" onClick={() => setAction({ kind: 'grant', tenant: t })}>Plan</Button>
                    {t.suspended_at ? (
                      <Button icon={CirclePlay} size="sm" variant="secondary" onClick={() => setAction({ kind: 'reinstate', tenant: t })}>Réactiver</Button>
                    ) : (
                      <Button icon={CirclePause} size="sm" variant="ghost" onClick={() => setAction({ kind: 'suspend', tenant: t })}>Suspendre</Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {visible.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-muted">Aucune entreprise.</td></tr>
            ) : null}
          </tbody>
        </table>
      </Card>

      <Dialog
        open={!!action}
        onClose={() => setAction(null)}
        title={action?.kind === 'grant' ? `Accorder un plan — ${action.tenant.name}` : action?.kind === 'suspend' ? `Suspendre — ${action.tenant.name}` : `Réactiver — ${action?.tenant.name ?? ''}`}
      >
        <form onSubmit={submit} className="space-y-3" noValidate>
          {error ? <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p> : null}
          {action?.kind === 'grant' ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Plan" htmlFor="g-plan">
                <Select id="g-plan" name="plan" defaultValue="pro">
                  <option value="starter">Starter</option>
                  <option value="pro">Pro</option>
                  <option value="enterprise">Entreprise</option>
                  <option value="free">Gratuit</option>
                </Select>
              </Field>
              <Field label="Durée (jours)" htmlFor="g-days">
                <Input id="g-days" name="days" type="number" min={1} max={3660} defaultValue={30} />
              </Field>
            </div>
          ) : null}
          <Field label={action?.kind === 'grant' ? 'Motif (obligatoire)' : 'Motif'} htmlFor="g-reason" hint="Conservé dans le journal d'audit.">
            <Input id="g-reason" name="reason" required={action?.kind === 'grant'} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button icon={X} variant="secondary" onClick={() => setAction(null)}>Annuler</Button>
            <Button icon={Check} type="submit" variant={action?.kind === 'suspend' ? 'danger' : 'primary'} loading={busy}>Confirmer</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
