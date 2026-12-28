'use client';

import * as React from 'react';
import { Check, CircleCheck, Copy, FileDown, FileUp, Languages, LayoutTemplate, Printer, Send, Share2 } from 'lucide-react';
import { Glyph, Ribbon, RibbonButton, RibbonGroup, ribbonItemClass, RibbonLabel } from '@devispro/ui';
import type { QuoteStatus } from '@devispro/core';
import type { TranslationStatus } from '../translation-status';
import { AmendmentsLink, BillingLink, PriceRequestsLink, ProformaLink } from './billing-link';
import { ProjectLink } from './project-link';

/**
 * Ruban du devis : toutes les commandes dans l'en-tête fixe, par groupes (document, étape, devis).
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
  return (
    <Ribbon label="Actions du devis">
      <RibbonGroup tone="brand">
        <a href={`/devis/${p.quoteId}/print`} target="_blank" rel="noopener" className={ribbonItemClass({ primary: p.status === 'draft' })}>
          <Glyph icon={Printer} /> <RibbonLabel short="PDF">PDF / Imprimer</RibbonLabel>
        </a>
        <RibbonButton onClick={p.onShare}>
          <Glyph icon={Share2} /> <RibbonLabel>WhatsApp</RibbonLabel>
        </RibbonButton>
        {hasTranslation ? (
          <a href={`/devis/${p.quoteId}/print?lang=en`} target="_blank" rel="noopener" className={ribbonItemClass()}>
            <Glyph icon={Printer} /> <RibbonLabel short="PDF EN">Imprimer (EN)</RibbonLabel>
          </a>
        ) : null}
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
              <AmendmentsLink quoteId={p.quoteId} />
              <ProjectLink quoteId={p.quoteId} title={p.title} canWrite={p.canWrite} projectId={p.projectId} onStarted={p.onStarted} />
            </>
          ) : null}
        </RibbonGroup>
      ) : null}

      <RibbonGroup tone="slate">
        {p.canWrite ? (
          <RibbonButton onClick={p.onDuplicate} disabled={p.duplicating}>
            <Glyph icon={Copy} /> <RibbonLabel>Dupliquer</RibbonLabel>
          </RibbonButton>
        ) : null}
        {p.canWrite ? (
          <RibbonButton onClick={p.onSaveTemplate}>
            <Glyph icon={LayoutTemplate} /> <RibbonLabel>Modèle</RibbonLabel>
          </RibbonButton>
        ) : null}
        {p.canWrite && p.status !== 'accepted' ? (
          <RibbonButton onClick={p.onImport}>
            <Glyph icon={FileUp} /> <RibbonLabel>Importer</RibbonLabel>
          </RibbonButton>
        ) : null}
        {p.itemCount > 0 ? (
          <RibbonButton onClick={p.onExport}>
            <Glyph icon={FileDown} /> <RibbonLabel>Exporter</RibbonLabel>
          </RibbonButton>
        ) : null}
        <ProformaLink quoteId={p.quoteId} />
        <PriceRequestsLink quoteId={p.quoteId} />
      </RibbonGroup>
    </Ribbon>
  );
}
