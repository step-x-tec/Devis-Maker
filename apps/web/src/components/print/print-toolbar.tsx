'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Palette, Printer, Star } from 'lucide-react';
import { Button, cn, useToast } from '@devispro/ui';
import { PRINT_TEMPLATES, friendlyError, type PdfSpec, type PrintTemplateId } from '@devispro/core';
import { PdfActions } from './pdf-actions';
import { saveCompanyProfile } from '@/lib/company-queries';
import { useTenant } from '../tenant-context';

/**
 * Barre d'outils de la page d'impression (masquée à l'impression). Le choix est porté par l'adresse de la page
 * (`?modele=…&signature=0…`) : l'aperçu change instantanément, se partage et se conserve en rechargeant.
 * « Utiliser par défaut » l'enregistre pour tous les devis de l'entreprise (propriétaire / administrateur).
 */
export function PrintToolbar({
  template,
  savedTemplate,
  signature,
  words,
  breakdown,
  hasBreakdown,
  canSaveDefault,
  pdf,
}: {
  template: PrintTemplateId;
  savedTemplate: PrintTemplateId;
  signature: boolean;
  words: boolean;
  breakdown: boolean;
  hasBreakdown: boolean;
  canSaveDefault: boolean;
  pdf: PdfSpec;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const { tenantId } = useTenant();
  const [saving, setSaving] = React.useState(false);

  function set(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  async function saveDefault() {
    setSaving(true);
    try {
      // L'annexe (coûts et marge) n'est enregistrée par défaut que si son interrupteur est visible : jamais à partir d'un simple lien ?detail=1
      await saveCompanyProfile(tenantId, {
        template,
        show_signature: signature,
        show_amount_words: words,
        ...(hasBreakdown ? { show_breakdown: breakdown } : {}),
      });
      toast.success('Modèle enregistré par défaut pour tous vos devis.');
      router.refresh();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  }

  const toggles: Array<[string, string, boolean]> = [
    ['signature', 'Cadres de signature', signature],
    ['mots', 'Montant en lettres', words],
    ...(hasBreakdown ? ([['detail', 'Annexe : détail des prix', breakdown]] as Array<[string, string, boolean]>) : []),
  ];

  return (
    <div className="no-print mb-5 space-y-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Modèle d'impression</p>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/reglages/impression" className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-muted hover:text-ink">
            <Palette className="size-4" aria-hidden /> Logo et couleurs
          </Link>
          <PdfActions spec={pdf} />
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden /> Imprimer / PDF
          </Button>
        </div>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Choisir le modèle">
        {PRINT_TEMPLATES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => set('modele', t.id)}
            aria-pressed={template === t.id}
            title={t.description}
            className={cn(
              'h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors',
              template === t.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-surface text-muted hover:text-ink',
            )}
          >
            {t.name}
            {savedTemplate === t.id ? <span className="ml-1.5 text-xs opacity-80">· défaut</span> : null}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {toggles.map(([key, label, on]) => (
          <label key={key} className="inline-flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" checked={on} onChange={(e) => set(key, e.target.checked ? '1' : '0')} className="size-4 accent-brand-600" />
            {label}
          </label>
        ))}
        {canSaveDefault ? (
          <Button variant="secondary" size="sm" onClick={saveDefault} loading={saving} className="ml-auto">
            <Star className="size-4" aria-hidden /> Utiliser par défaut
          </Button>
        ) : null}
      </div>
      {breakdown ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">L'annexe « détail des prix » montre vos coûts, frais généraux et marge à la personne qui reçoit le devis.</p>
      ) : null}
    </div>
  );
}
