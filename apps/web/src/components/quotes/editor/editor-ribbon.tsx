'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, CircleCheck, Copy, FileCheck2, FileDiff, FileDown, FileText, FileUp, Languages, LayoutTemplate, Printer, Send, Share2, Tags } from 'lucide-react';
import { Glyph, Ribbon, RibbonButton, RibbonGroup, RibbonLabel, RibbonMenu, type MenuEntry } from '@devispro/ui';
import type { QuoteStatus } from '@devispro/core';
import type { TranslationStatus } from '../translation-status';
import { BillingLink } from './billing-link';
import { ProjectLink } from './project-link';

/**
 * Ruban du devis : toutes les commandes dans l'en-tête fixe, par groupes (document, étape, devis).
 * Les commandes de même famille sont rangées dans un menu : « Export » (PDF, PDF en anglais, Excel), « Réutiliser » (dupliquer, modèle, importer)
 * et « Documents » (pro forma, demande de prix, avenants) : 6 à 7 plaques sur téléphone au lieu de 12.
 * L'étape suivante (envoyé → accepté → facturer / chantier) est en couleur : c'est le geste qui fait avancer.
 */
export function EditorRibbon(p: {
  quoteId: string;
  title: string;
  status: QuoteStatus;
  itemCount: number;
  canWrite: boolean;
  translationStatus: TranslationStatus;
  duplicating: boolean;
  projectId: string | null;
  onStarted: (projectId: string) => void;
  onShare: () => void;
  onTranslate: () => void;
  onDuplicate: () => void;
  onSaveTemplate: () => void;
  onImport: () => void;
  onExport: () => void;
  onSent: () => void;
  onAccepted: () => void;
}) {
  const hasStep = (p.canWrite && ((p.status === 'draft' && p.itemCount > 0) || p.status === 'sent')) || p.status === 'accepted';
  const hasTranslation = p.translationStatus === 'current' || p.translationStatus === 'stale';
  const router = useRouter();
  const open = (path: string) => window.open(path, '_blank', 'noopener');

  const exportEntries: MenuEntry[] = [
    { label: 'PDF / Imprimer', icon: <Printer />, onSelect: () => open(`/devis/${p.quoteId}/print`) },
    ...(hasTranslation ? [{ label: 'PDF en anglais', icon: <Languages />, onSelect: () => open(`/devis/${p.quoteId}/print?lang=en`) } satisfies MenuEntry] : []),
    ...(p.itemCount > 0 ? [{ label: 'Exporter vers Excel (CSV)', icon: <FileDown />, onSelect: p.onExport } satisfies MenuEntry] : []),
  ];
  const reuseEntries: MenuEntry[] = [
    { label: 'Dupliquer le devis', icon: <Copy />, onSelect: p.onDuplicate, disabled: p.duplicating },
    { label: 'Enregistrer comme modèle', icon: <LayoutTemplate />, onSelect: p.onSaveTemplate },
    ...(p.status !== 'accepted' ? [{ label: 'Importer des lignes', icon: <FileUp />, onSelect: p.onImport } satisfies MenuEntry] : []),
  ];
  const documentEntries: MenuEntry[] = [
    { label: 'Pro forma', icon: <FileCheck2 />, onSelect: () => router.push(`/devis/${p.quoteId}/proforma`) },
    { label: 'Demande de prix', icon: <Tags />, onSelect: () => router.push(`/devis/${p.quoteId}/prix`) },
    ...(p.status === 'accepted' ? [{ label: 'Avenants', icon: <FileDiff />, onSelect: () => router.push(`/devis/${p.quoteId}/avenants`) } satisfies MenuEntry] : []),
  ];
  return (
    <Ribbon label="Actions du devis">
      <RibbonGroup tone="brand">
        <RibbonMenu label="Export" icon={FileDown} primary={p.status === 'draft'} entries={exportEntries} />
        <RibbonButton onClick={p.onShare}>
          <Glyph icon={Share2} /> <RibbonLabel>WhatsApp</RibbonLabel>
        </RibbonButton>
        <RibbonButton onClick={p.onTranslate}>
          <Glyph icon={Languages} /> <RibbonLabel>Traduire</RibbonLabel>
          {p.translationStatus === 'current' ? <span className="max-sm:absolute max-sm:right-2.5 max-sm:top-0 max-sm:grid max-sm:size-4 max-sm:place-items-center max-sm:rounded-md max-sm:bg-surface">
              <Check className="!size-3.5 text-emerald-500" aria-label="Traduction à jour" />
            </span> : null}
          {p.translationStatus === 'stale' ? (
            <>
              <span className="rounded bg-amber-500/20 px-1 text-[10px] font-semibold text-amber-700 max-sm:sr-only dark:text-amber-300">à revoir</span>
              <span aria-hidden className="absolute right-3 top-0.5 size-2.5 rounded-sm bg-amber-500 ring-2 ring-surface sm:hidden" />
            </>
          ) : null}
        </RibbonButton>
      </RibbonGroup>

      {hasStep ? (
        <RibbonGroup tone="green">
          {p.canWrite && p.status === 'draft' ? (
            <RibbonButton onClick={p.onSent}>
              <Glyph icon={Send} /> <RibbonLabel short="Envoyé">Marquer envoyé</RibbonLabel>
            </RibbonButton>
          ) : null}
          {p.canWrite && p.status === 'sent' ? (
            <RibbonButton primary onClick={p.onAccepted}>
              <Glyph icon={CircleCheck} /> <RibbonLabel short="Accepté">Le client a accepté</RibbonLabel>
            </RibbonButton>
          ) : null}
          {p.status === 'accepted' ? (
            <>
              <BillingLink quoteId={p.quoteId} />
              <ProjectLink quoteId={p.quoteId} title={p.title} canWrite={p.canWrite} projectId={p.projectId} onStarted={p.onStarted} />
            </>
          ) : null}
        </RibbonGroup>
      ) : null}

      <RibbonGroup tone="slate">
        {p.canWrite ? <RibbonMenu label="Réutiliser" icon={Copy} entries={reuseEntries} /> : null}
        <RibbonMenu label="Documents" short="Docs" icon={FileText} entries={documentEntries} />
      </RibbonGroup>
    </Ribbon>
  );
}
