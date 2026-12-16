'use client';

import { KeyRound } from 'lucide-react';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button, Field, Input, useToast } from '@devispro/ui';
import { friendlyError, licenseKeySchema } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';

export function RedeemForm() {
  const { tenantId, tenantName } = useTenant();
  const formRef = React.useRef<HTMLFormElement>(null);
  const [pendingKey, setPendingKey] = React.useState<string | null>(null);
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  // Étape 1 : vérifier le format, puis demander confirmation (une clé est à usage unique)
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = licenseKeySchema.safeParse(new FormData(e.currentTarget).get('key'));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Clé invalide');
      return;
    }
    setError(null);
    setPendingKey(parsed.data);
  }

  // Étape 2 : activation
  async function redeem(key: string) {
    setLoading(true);
    const { data, error: err } = await supabaseBrowser().rpc('redeem_license', { p_tenant: tenantId, p_key: key });
    setLoading(false);
    setPendingKey(null);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    const result = data as { ok: boolean; plan?: string } | null;
    if (!result?.ok) {
      setError('Clé invalide, déjà utilisée ou révoquée.');
      return;
    }
    toast.success(`Plan ${result.plan} activé. Merci !`);
    formRef.current?.reset();
    router.refresh();
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <Field label="Clé de licence" htmlFor="key" error={error} className="flex-1">
        <Input id="key" name="key" placeholder="DPRO-XXXX-XXXX-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} className="font-mono uppercase" />
      </Field>
      <Button icon={KeyRound} type="submit" loading={loading} className="sm:mt-[1.65rem]">
        Activer
      </Button>
      <ConfirmDialog
        open={pendingKey !== null}
        onClose={() => setPendingKey(null)}
        tone="warning"
        title="Activer cette clé de licence ?"
        confirmLabel="Activer la clé"
        loading={loading}
        onConfirm={() => pendingKey && void redeem(pendingKey)}
      >
        <p>
          La clé <span className="font-mono">{pendingKey}</span> sera liée à l’entreprise <strong>{tenantName}</strong>.
        </p>
        <p className="text-muted">Une clé ne s’utilise qu’une seule fois : vérifiez que c’est bien la bonne entreprise.</p>
      </ConfirmDialog>
    </form>
  );
}
