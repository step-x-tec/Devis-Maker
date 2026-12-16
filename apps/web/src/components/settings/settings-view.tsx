'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Download, Printer, Save } from 'lucide-react';
import { Button, Card, Field, Input, Select, useToast } from '@devispro/ui';
import { COUNTRIES, countryByCode, friendlyError, onboardingSchema } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useTenant } from '../tenant-context';
import { ThemePicker } from './theme-picker';

export function SettingsView({
  tenant,
  profile,
  canEditTenant,
}: {
  tenant: { name: string; country: string; currency: string };
  profile: { display_name: string; phone: string };
  canEditTenant: boolean;
}) {
  const { tenantId, userId } = useTenant();
  const router = useRouter();
  const toast = useToast();
  const sb = React.useMemo(() => supabaseBrowser(), []);
  const [country, setCountry] = React.useState(tenant.country);
  const [busy, setBusy] = React.useState<'tenant' | 'profile' | 'export' | null>(null);

  async function saveTenant(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const c = countryByCode(country);
    const parsed = onboardingSchema.safeParse({ name: new FormData(e.currentTarget).get('name'), country, currency: c.currency });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Valeur invalide');
      return;
    }
    setBusy('tenant');
    const { error } = await sb.from('tenants').update(parsed.data).eq('id', tenantId);
    setBusy(null);
    if (error) return toast.error(friendlyError(error));
    toast.success('Entreprise mise à jour');
    router.refresh();
  }

  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const display_name = String(f.get('display_name') ?? '').trim().slice(0, 120) || null;
    const phone = String(f.get('phone') ?? '').trim().slice(0, 40) || null;
    setBusy('profile');
    const { error } = await sb.from('profiles').update({ display_name, phone }).eq('user_id', userId);
    setBusy(null);
    if (error) return toast.error(friendlyError(error));
    toast.success('Profil mis à jour');
    router.refresh();
  }

  /** Export complet des données de l'entreprise (droit de récupérer ses données). */
  async function exportData() {
    setBusy('export');
    try {
      const [clients, quotes, items] = await Promise.all([
        sb.from('clients').select('*').eq('tenant_id', tenantId),
        sb.from('quotes').select('*').eq('tenant_id', tenantId),
        sb.from('quote_items').select('*').eq('tenant_id', tenantId),
      ]);
      const err = clients.error ?? quotes.error ?? items.error;
      if (err) throw err;
      const payload = {
        exported_at: new Date().toISOString(),
        format: 'devispro-export-v1',
        clients: clients.data,
        quotes: quotes.data,
        quote_items: items.data,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `devispro-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success('Export téléchargé');
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <h2 className="mb-1 font-semibold">Apparence</h2>
        <p className="mb-3 text-sm text-muted">S'applique tout de suite sur cet appareil.</p>
        <ThemePicker />
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">Entreprise</h2>
        <form onSubmit={saveTenant} className="space-y-3" noValidate>
          <Field label="Nom" htmlFor="t-name">
            <Input id="t-name" name="name" defaultValue={tenant.name} disabled={!canEditTenant} />
          </Field>
          <Field label="Pays" htmlFor="t-country" hint={`Devise : ${countryByCode(country).currency}. Les devis existants gardent leur devise.`}>
            <Select id="t-country" value={country} onChange={(e) => setCountry(e.target.value)} disabled={!canEditTenant}>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          {canEditTenant ? (
            <Button icon={Save} type="submit" loading={busy === 'tenant'}>
              Enregistrer
            </Button>
          ) : (
            <p className="text-sm text-muted">Seuls les administrateurs peuvent modifier l'entreprise.</p>
          )}
        </form>
      </Card>

      <Card className="lg:col-span-2">
        <h2 className="mb-1 font-semibold">Impression des devis</h2>
        <p className="mb-3 text-sm text-muted">Logo, coordonnées, couleur, moyens de paiement et 5 modèles de mise en page pour vos devis PDF.</p>
        <Link href="/reglages/impression" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:border-brand-500">
          <Printer className="size-4" aria-hidden /> Personnaliser l'impression
        </Link>
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">Mon profil</h2>
        <form onSubmit={saveProfile} className="space-y-3" noValidate>
          <Field label="Nom affiché" htmlFor="p-name">
            <Input id="p-name" name="display_name" defaultValue={profile.display_name} autoComplete="name" />
          </Field>
          <Field label="Téléphone" htmlFor="p-phone">
            <Input id="p-phone" name="phone" type="tel" inputMode="tel" defaultValue={profile.phone} autoComplete="tel" />
          </Field>
          <Button icon={Save} type="submit" loading={busy === 'profile'}>
            Enregistrer
          </Button>
        </form>
      </Card>

      <Card className="lg:col-span-2">
        <h2 className="mb-1 font-semibold">Mes données</h2>
        <p className="mb-4 text-sm text-muted">
          Vos données vous appartiennent. Téléchargez à tout moment une copie complète de vos clients et de vos devis (format JSON).
        </p>
        <Button variant="secondary" onClick={exportData} loading={busy === 'export'}>
          <Download className="size-4" aria-hidden /> Exporter mes données
        </Button>
      </Card>
    </div>
  );
}
