'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Save, Trash2 } from 'lucide-react';
import { Button, Card, Field, Input, Textarea, cn, useToast } from '@devispro/ui';
import {
  DEFAULT_ACCENT,
  PRINT_TEMPLATES,
  companyProfileSchema,
  friendlyError,
  normalizeAccent,
  resolvePrintTemplate,
  samplePrintDoc,
  type PrintProfileInput,
  type PrintTemplateId,
} from '@devispro/core';
import { saveCompanyProfile, type CompanyProfileRow } from '@/lib/company-queries';
import { prepareLogo } from '@/lib/logo';
import { useTenant } from '../tenant-context';
import { PrintDocument } from './render';
import { ScaledPage } from './scaled-page';

const PRESETS = ['#00335f', '#1e3a8a', '#0f766e', '#b45309', '#b91c1c', '#6d28d9', '#0f172a'];

interface Form {
  legal_name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  tax_id: string;
  registration_no: string;
  payment_info: string;
  footer_text: string;
  logo: string | null;
  accent: string;
  template: PrintTemplateId;
  show_signature: boolean;
  show_amount_words: boolean;
  show_breakdown: boolean;
}

const fromRow = (r: CompanyProfileRow | null): Form => ({
  legal_name: r?.legal_name ?? '',
  tagline: r?.tagline ?? '',
  address: r?.address ?? '',
  phone: r?.phone ?? '',
  email: r?.email ?? '',
  website: r?.website ?? '',
  tax_id: r?.tax_id ?? '',
  registration_no: r?.registration_no ?? '',
  payment_info: r?.payment_info ?? '',
  footer_text: r?.footer_text ?? '',
  logo: r?.logo ?? null,
  accent: normalizeAccent(r?.accent ?? DEFAULT_ACCENT),
  template: resolvePrintTemplate(r?.template),
  show_signature: r?.show_signature ?? true,
  show_amount_words: r?.show_amount_words ?? true,
  show_breakdown: r?.show_breakdown ?? false,
});

const toProfile = (f: Form): PrintProfileInput => ({
  legal_name: f.legal_name.trim() || null,
  tagline: f.tagline.trim() || null,
  address: f.address.trim() || null,
  phone: f.phone.trim() || null,
  email: f.email.trim() || null,
  website: f.website.trim() || null,
  tax_id: f.tax_id.trim() || null,
  registration_no: f.registration_no.trim() || null,
  payment_info: f.payment_info.trim() || null,
  footer_text: f.footer_text.trim() || null,
  logo: f.logo,
  accent: f.accent,
  template: f.template,
  show_signature: f.show_signature,
  show_amount_words: f.show_amount_words,
  show_breakdown: f.show_breakdown,
});

export function PrintSettings({ initial, tenantName, currency, canEdit }: { initial: CompanyProfileRow | null; tenantName: string; currency: string; canEdit: boolean }) {
  const { tenantId } = useTenant();
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = React.useState<Form>(() => fromRow(initial));
  const [saved, setSaved] = React.useState<Form>(() => fromRow(initial));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [logoBusy, setLogoBusy] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const dirty = JSON.stringify(f) !== JSON.stringify(saved);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  // L'aperçu suit la saisie sans bloquer le clavier : rendu différé des 6 pages d'exemple
  const deferred = React.useDeferredValue(f);
  const sampleProfile = React.useMemo(() => toProfile(deferred), [deferred]);
  const docFor = React.useCallback((t: PrintTemplateId) => {
    const d = samplePrintDoc({ ...sampleProfile, template: t }, tenantName, 'fr', currency, true);
    return d;
  }, [sampleProfile, tenantName, currency]);

  // Avertit avant de quitter avec des changements non enregistrés
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoBusy(true);
    try {
      set('logo', await prepareLogo(file));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : friendlyError(err));
    } finally {
      setLogoBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const parsed = companyProfileSchema.safeParse({ ...f });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message;
      setErrors(next);
      toast.error(parsed.error.issues[0]?.message ?? 'Valeur invalide');
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await saveCompanyProfile(tenantId, parsed.data);
      setSaved(f);
      toast.success('Impression enregistrée : elle s’applique à tous vos devis.');
      router.refresh();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  const ro = !canEdit;
  return (
    <form onSubmit={save} noValidate className="grid gap-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="space-y-5">
        {ro ? <p className="rounded-xl border border-line bg-surface p-3 text-sm text-muted">Seuls le propriétaire et les administrateurs peuvent modifier l'impression. Vous voyez ici ce qui est appliqué.</p> : null}

        <Card>
          <h2 className="mb-3 font-semibold">Modèle</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
            {PRINT_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={ro}
                onClick={() => set('template', t.id)}
                aria-pressed={f.template === t.id}
                className={cn('rounded-xl border p-1.5 text-left transition-colors', f.template === t.id ? 'border-brand-600 ring-2 ring-brand-600/30' : 'border-line hover:border-brand-500')}
              >
                <div className="overflow-hidden rounded-lg border border-line">
                  <ScaledPage maxHeight={130}>
                    <PrintDocument doc={docFor(t.id)} />
                  </ScaledPage>
                </div>
                <p className="mt-1.5 px-1 text-sm font-medium">{t.name}</p>
                <p className="px-1 pb-1 text-xs text-muted">{t.description}</p>
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">Logo et couleur</h2>
          <div className="flex items-center gap-4">
            <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-white">
              {f.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.logo} alt="Logo" className="max-h-full max-w-full object-contain" />
              ) : (
                <ImagePlus className="size-6 text-muted" aria-hidden />
              )}
            </div>
            <div className="space-y-2">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id="logo-file" onChange={onLogo} disabled={ro} />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" size="sm" icon={ImagePlus} loading={logoBusy} disabled={ro} onClick={() => fileRef.current?.click()}>
                  {f.logo ? 'Changer le logo' : 'Ajouter un logo'}
                </Button>
                {f.logo ? (
                  <Button type="button" variant="ghost" size="sm" icon={Trash2} disabled={ro} onClick={() => set('logo', null)}>
                    Retirer
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted">PNG, JPEG ou WebP. Réduit automatiquement pour l'impression.</p>
            </div>
          </div>
          <div className="mt-4">
            <p className="mb-1.5 text-sm font-medium">Couleur d'accent</p>
            <div className="flex flex-wrap items-center gap-2">
              {PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={ro}
                  aria-label={`Couleur ${c}`}
                  aria-pressed={f.accent === c}
                  onClick={() => set('accent', c)}
                  className={cn('size-9 rounded-full border-2', f.accent === c ? 'border-ink' : 'border-transparent ring-1 ring-line')}
                  style={{ background: c }}
                />
              ))}
              <label className="inline-flex items-center gap-2 text-sm text-muted">
                <input type="color" value={f.accent} disabled={ro} onChange={(e) => set('accent', normalizeAccent(e.target.value))} className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-transparent p-0.5" aria-label="Choisir une autre couleur" />
                Autre
              </label>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">Coordonnées sur le devis</h2>
          <div className="space-y-3">
            <Field label="Raison sociale" htmlFor="c-legal" hint={`Laissez vide pour afficher « ${tenantName} ».`} error={errors.legal_name}>
              <Input id="c-legal" value={f.legal_name} onChange={(e) => set('legal_name', e.target.value)} disabled={ro} maxLength={160} />
            </Field>
            <Field label="Activité (sous le nom)" htmlFor="c-tag" error={errors.tagline}>
              <Input id="c-tag" value={f.tagline} onChange={(e) => set('tagline', e.target.value)} disabled={ro} maxLength={160} placeholder="Électricité · Plomberie · Maçonnerie" />
            </Field>
            <Field label="Adresse" htmlFor="c-addr" error={errors.address}>
              <Textarea id="c-addr" rows={2} value={f.address} onChange={(e) => set('address', e.target.value)} disabled={ro} maxLength={400} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Téléphone" htmlFor="c-phone" error={errors.phone}>
                <Input id="c-phone" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} disabled={ro} maxLength={60} />
              </Field>
              <Field label="E-mail" htmlFor="c-mail" error={errors.email}>
                <Input id="c-mail" inputMode="email" value={f.email} onChange={(e) => set('email', e.target.value)} disabled={ro} maxLength={254} />
              </Field>
            </div>
            <Field label="Site web" htmlFor="c-web" error={errors.website}>
              <Input id="c-web" value={f.website} onChange={(e) => set('website', e.target.value)} disabled={ro} maxLength={200} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="NIF / IFU" htmlFor="c-nif" error={errors.tax_id}>
                <Input id="c-nif" value={f.tax_id} onChange={(e) => set('tax_id', e.target.value)} disabled={ro} maxLength={60} />
              </Field>
              <Field label="RCCM" htmlFor="c-rccm" error={errors.registration_no}>
                <Input id="c-rccm" value={f.registration_no} onChange={(e) => set('registration_no', e.target.value)} disabled={ro} maxLength={60} />
              </Field>
            </div>
            <Field label="Moyens de paiement" htmlFor="c-pay" hint="Banque, Mobile Money… affichés sous les totaux." error={errors.payment_info}>
              <Textarea id="c-pay" rows={3} value={f.payment_info} onChange={(e) => set('payment_info', e.target.value)} disabled={ro} maxLength={600} />
            </Field>
            <Field label="Mentions de bas de page" htmlFor="c-foot" hint="Mentions légales ou conditions que votre pays ou votre métier exigent : à vous de les rédiger." error={errors.footer_text}>
              <Textarea id="c-foot" rows={3} value={f.footer_text} onChange={(e) => set('footer_text', e.target.value)} disabled={ro} maxLength={600} />
            </Field>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">Options</h2>
          <div className="space-y-2.5 text-sm">
            {(
              [
                ['show_signature', 'Cadres de signature (« Bon pour accord »)'],
                ['show_amount_words', 'Montant total en toutes lettres'],
                ['show_breakdown', 'Annexe « détail des prix » (lignes qui ont un sous-détail)'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex min-h-9 items-center gap-2.5">
                <input type="checkbox" checked={f[key]} disabled={ro} onChange={(e) => set(key, e.target.checked)} className="size-4 accent-brand-600" />
                {label}
              </label>
            ))}
            {f.show_breakdown ? <p className="text-xs text-amber-700 dark:text-amber-300">Attention : cette annexe montre vos coûts, frais généraux et marge à la personne qui reçoit le devis.</p> : null}
          </div>
        </Card>

        {canEdit ? (
          <div className="sticky bottom-20 z-10 flex items-center gap-3 rounded-2xl border border-line bg-surface/95 p-3 shadow-lg backdrop-blur lg:bottom-4">
            <Button icon={Save} type="submit" loading={busy} disabled={!dirty}>
              Enregistrer
            </Button>
            <span className="text-sm text-muted">{dirty ? 'Modifications non enregistrées' : 'Tout est enregistré'}</span>
          </div>
        ) : null}
      </div>

      <div className="lg:sticky lg:top-4 lg:self-start">
        <p className="mb-2 text-sm font-medium">
          Aperçu <span className="font-normal text-muted">(devis d'exemple, vos coordonnées réelles)</span>
        </p>
        <div className="overflow-hidden rounded-xl border border-line shadow-sm">
          <ScaledPage>
            <PrintDocument doc={docFor(f.template)} />
          </ScaledPage>
        </div>
      </div>
    </form>
  );
}
