'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Ban, Check, Copy, Download, KeyRound } from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, Field, Input, Select, useToast } from '@devispro/ui';
import { CONFIRM_WORDS, formatDate, friendlyError, generateLicensesSchema, matchesTyped } from '@devispro/core';
import type { Row } from '@devispro/db';
import { supabaseBrowser } from '@/lib/supabase/client';

type Key = Row<'license_keys'>;

export function LicencesView({ initial, tenantNames }: { initial: Key[]; tenantNames: Record<string, string> }) {
  const router = useRouter();
  const toast = useToast();
  const sb = React.useMemo(() => supabaseBrowser(), []);
  const [busy, setBusy] = React.useState(false);
  const [generated, setGenerated] = React.useState<{ license_key: string; hint: string; plan: string }[] | null>(null);

  async function generate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = generateLicensesSchema.safeParse({ plan: f.get('plan'), duration_days: f.get('duration_days'), qty: f.get('qty') });
    if (!parsed.success) return toast.error(parsed.error.issues[0]?.message ?? 'Valeurs invalides');
    setBusy(true);
    const { data, error } = await sb.rpc('admin_generate_license_keys', {
      p_plan: parsed.data.plan,
      p_duration_days: parsed.data.duration_days,
      p_qty: parsed.data.qty,
    });
    setBusy(false);
    if (error || !data) return toast.error(friendlyError(error));
    setGenerated(data.map((k) => ({ ...k, plan: parsed.data.plan })));
    toast.success(`${data.length} clé(s) générée(s). Copiez-les maintenant.`);
    router.refresh();
  }

  const [revoking, setRevoking] = React.useState<Row<'license_keys'> | null>(null);
  const [revokeBusy, setRevokeBusy] = React.useState(false);
  const [revokeError, setRevokeError] = React.useState<string | null>(null);

  async function revoke(id: string) {
    setRevokeBusy(true);
    setRevokeError(null);
    const { error } = await sb.rpc('admin_revoke_license_key', { p_id: id });
    setRevokeBusy(false);
    if (error) return setRevokeError(friendlyError(error));
    setRevoking(null);
    toast.success('Clé révoquée');
    router.refresh();
  }

  function download() {
    if (!generated) return;
    const csv = 'cle,plan\n' + generated.map((k) => `${k.license_key},${k.plan}`).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `licences-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const status = (k: Key) =>
    k.revoked_at ? <Badge tone="danger">Révoquée</Badge> : k.redeemed_at ? <Badge tone="success">Activée</Badge> : <Badge tone="info">Disponible</Badge>;

  return (
    <div className="space-y-5">
      <Card>
        <h2 className="mb-3 flex items-center gap-2 font-semibold">
          <KeyRound className="size-4" aria-hidden /> Générer des clés
        </h2>
        <form onSubmit={generate} noValidate className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <Field label="Plan" htmlFor="l-plan">
            <Select id="l-plan" name="plan" defaultValue="pro">
              <option value="starter">Starter</option>
              <option value="pro">Pro</option>
              <option value="enterprise">Entreprise</option>
            </Select>
          </Field>
          <Field label="Durée (jours)" htmlFor="l-days">
            <Input id="l-days" name="duration_days" type="number" min={1} max={3660} defaultValue={30} />
          </Field>
          <Field label="Quantité" htmlFor="l-qty">
            <Input id="l-qty" name="qty" type="number" min={1} max={200} defaultValue={1} />
          </Field>
          <Button icon={KeyRound} type="submit" loading={busy}>Générer</Button>
        </form>

        {generated ? (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
            <p className="mb-2 text-sm font-medium">
              ⚠️ Visible une seule fois : copiez ces clés avant de quitter cette page.
            </p>
            <pre className="max-h-56 overflow-auto rounded-lg bg-surface p-3 font-mono text-sm">{generated.map((k) => k.license_key).join('\n')}</pre>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(generated.map((k) => k.license_key).join('\n'));
                  toast.success('Copié');
                }}
              >
                <Copy className="size-4" aria-hidden /> Copier
              </Button>
              <Button size="sm" variant="secondary" onClick={download}>
                <Download className="size-4" aria-hidden /> CSV
              </Button>
              <Button icon={Check} size="sm" variant="ghost" onClick={() => setGenerated(null)}>J'ai copié les clés</Button>
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="overflow-x-auto p-0 sm:p-0">
        <table className="w-full min-w-[44rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="px-4 py-3 font-medium">Fin de clé</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium">Durée</th>
              <th className="px-4 py-3 font-medium">Statut</th>
              <th className="px-4 py-3 font-medium">Activée par</th>
              <th className="px-4 py-3 font-medium">Créée</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {initial.map((k) => (
              <tr key={k.id}>
                <td className="px-4 py-3 font-mono">…{k.key_hint}</td>
                <td className="px-4 py-3"><Badge tone="brand">{k.plan_code}</Badge></td>
                <td className="px-4 py-3 tabular-nums">{k.duration_days} j</td>
                <td className="px-4 py-3">{status(k)}</td>
                <td className="px-4 py-3 text-muted">{k.redeemed_by_tenant ? (tenantNames[k.redeemed_by_tenant] ?? '—') : '—'}</td>
                <td className="px-4 py-3 text-muted">{formatDate(k.created_at)}</td>
                <td className="px-4 py-3 text-right">
                  {!k.redeemed_at && !k.revoked_at ? (
                    <Button icon={Ban} size="sm" variant="ghost" onClick={() => { setRevokeError(null); setRevoking(k); }}>Révoquer</Button>
                  ) : null}
                </td>
              </tr>
            ))}
            {initial.length === 0 ? <tr><td colSpan={7} className="px-4 py-10 text-center text-muted">Aucune clé.</td></tr> : null}
          </tbody>
        </table>
      </Card>
      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        title="Révoquer cette clé ?"
        confirmLabel="Révoquer la clé"
        loading={revokeBusy}
        error={revokeError}
        typed={{ word: CONFIRM_WORDS.revoke }}
        matches={matchesTyped}
        onConfirm={() => revoking && void revoke(revoking.id)}
      >
        <p>
          La clé <span className="font-mono">…{revoking?.key_hint}</span> ({revoking?.plan_code}, {revoking?.duration_days} j) ne pourra plus jamais être activée.
        </p>
        <p className="text-muted">La révocation est définitive et enregistrée dans le journal d’audit. Une clé déjà activée n’est pas concernée.</p>
      </ConfirmDialog>
    </div>
  );
}
