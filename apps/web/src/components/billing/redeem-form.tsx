'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button, Field, Input, useToast } from '@devispro/ui';
import { friendlyError, licenseKeySchema } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useTenant } from '../tenant-context';

export function RedeemForm() {
  const { tenantId } = useTenant();
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const parsed = licenseKeySchema.safeParse(new FormData(form).get('key'));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Clé invalide');
      return;
    }
    setError(null);
    setLoading(true);
    const { data, error: err } = await supabaseBrowser().rpc('redeem_license', { p_tenant: tenantId, p_key: parsed.data });
    setLoading(false);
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
    form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <Field label="Clé de licence" htmlFor="key" error={error} className="flex-1">
        <Input id="key" name="key" placeholder="DPRO-XXXX-XXXX-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} className="font-mono uppercase" />
      </Field>
      <Button type="submit" loading={loading} className="sm:mt-[1.65rem]">
        Activer
      </Button>
    </form>
  );
}
