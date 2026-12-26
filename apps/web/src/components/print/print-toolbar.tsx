'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Check, Palette, Star, TriangleAlert } from 'lucide-react';
import { Button, buttonClass, cn, useToast } from '@devispro/ui';
import { PRINT_TEMPLATES, friendlyError, type PdfSpec, type PrintTemplateId } from '@devispro/core';
import { PdfActions } from './pdf-actions';
import { OptionChip, PrintBar } from './print-bar';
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
    <PrintBar title="Modèle d'impression" hint="Le modèle choisi s'applique à l'impression ; le PDF à envoyer garde une mise en page unique et sobre." actions={<PdfActions spec={pdf} />} settings={false}>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Choisir le modèle</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PRINT_TEMPLATES.map((t) => {
            const on = template === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => set('modele', t.id)}
                aria-pressed={on}
                title={t.description}
                className={cn(
                  'relative flex min-h-12 flex-col items-start gap-0.5 rounded-lg border p-2.5 text-left transition-colors sm:min-h-[4.5rem]',
                  on ? 'border-brand-600 bg-brand-500/10 ring-1 ring-inset ring-brand-600' : 'border-line bg-surface hover:border-brand-300',
                )}
              >
                <span className="flex w-full items-center gap-1.5 pr-5 text-sm font-semibold">
                  <span className="truncate">{t.name}</span>
                </span>
                {on ? <Check className="absolute right-2 top-2.5 size-4 text-brand-600 dark:text-brand-300" aria-hidden /> : null}
                <span className="line-clamp-2 text-xs leading-snug text-muted max-sm:hidden">{t.description}</span>
                {savedTemplate === t.id ? (
                  <span className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-brand-700 dark:text-brand-300">
                    <Star className="size-3" aria-hidden /> Par défaut
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        {toggles.map(([key, label, on]) => (
          <OptionChip key={key} label={label} checked={on} onChange={(v) => set(key, v ? '1' : '0')} />
        ))}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:ml-auto sm:w-auto sm:justify-end">
          <Link href="/reglages/impression" className={buttonClass('ghost', 'md', 'sm:h-9')}>
            <Palette className="size-4" aria-hidden /> Logo et couleurs
          </Link>
          {canSaveDefault ? (
            <Button variant="secondary" icon={Star} onClick={saveDefault} loading={saving} className="sm:h-9">
              Utiliser par défaut
            </Button>
          ) : null}
        </div>
      </div>
      {breakdown ? (
        <p role="note" className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200">
          <TriangleAlert className="mt-px size-4 shrink-0" aria-hidden /> L'annexe « détail des prix » montre vos coûts, frais généraux et marge à la personne qui reçoit le devis.
        </p>
      ) : null}
    </PrintBar>
  );
}
