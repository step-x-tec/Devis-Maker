'use client';

import * as React from 'react';
import { Check, CircleCheck, Copy, FileDown, FileUp, Languages, LayoutTemplate, Printer, Send, Share2 } from 'lucide-react';
import { Ribbon, RibbonButton, RibbonGroup, RibbonLabel, ribbonItemClass } from '@devispro/ui';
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
      <RibbonGroup>
        <a href={`/devis/${p.quoteId}/print`} target="_blank" rel="noopener" className={ribbonItemClass({ primary: p.status === 'draft' })}>
          <Printer aria-hidden /> <RibbonLabel>PDF / Imprimer</RibbonLabel>
        </a>
        <RibbonButton onClick={p.onShare}>
          <Share2 aria-hidden /> <RibbonLabel>WhatsApp</RibbonLabel>
        </RibbonButton>
        {hasTranslation ? (
          <a href={`/devis/${p.quoteId}/print?lang=en`} target="_blank" rel="noopener" className={ribbonItemClass()}>
            <Printer aria-hidden /> <RibbonLabel>Imprimer (EN)</RibbonLabel>
          </a>
        ) : null}
        <RibbonButton onClick={p.onTranslate}>
          <Languages aria-hidden /> <RibbonLabel>Traduire</RibbonLabel>
          {p.translationStatus === 'current' ? <Check className="!size-3.5 text-emerald-500 max-sm:absolute max-sm:right-0.5 max-sm:top-0.5" aria-label="Traduction à jour" /> : null}
          {p.translationStatus === 'stale' ? (
            <>
              <span className="rounded bg-amber-500/20 px-1 text-[10px] font-semibold text-amber-700 max-sm:sr-only dark:text-amber-300">à revoir</span>
              <span aria-hidden className="absolute right-1 top-1 size-2 rounded-sm bg-amber-500 sm:hidden" />
            </>
          ) : null}
        </RibbonButton>
      </RibbonGroup>

      {hasStep ? (
        <RibbonGroup>
          {p.canWrite && p.status === 'draft' ? (
            <RibbonButton onClick={p.onSent}>
              <Send aria-hidden /> <RibbonLabel>Marquer envoyé</RibbonLabel>
            </RibbonButton>
          ) : null}
          {p.canWrite && p.status === 'sent' ? (
            <RibbonButton primary onClick={p.onAccepted}>
              <CircleCheck aria-hidden /> <RibbonLabel>Le client a accepté</RibbonLabel>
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

      <RibbonGroup>
        {p.canWrite ? (
          <RibbonButton onClick={p.onDuplicate} disabled={p.duplicating}>
            <Copy aria-hidden /> <RibbonLabel>Dupliquer</RibbonLabel>
          </RibbonButton>
        ) : null}
        {p.canWrite ? (
          <RibbonButton onClick={p.onSaveTemplate}>
            <LayoutTemplate aria-hidden /> <RibbonLabel>Modèle</RibbonLabel>
          </RibbonButton>
        ) : null}
        {p.canWrite && p.status !== 'accepted' ? (
          <RibbonButton onClick={p.onImport}>
            <FileUp aria-hidden /> <RibbonLabel>Importer</RibbonLabel>
          </RibbonButton>
        ) : null}
        {p.itemCount > 0 ? (
          <RibbonButton onClick={p.onExport}>
            <FileDown aria-hidden /> <RibbonLabel>Exporter</RibbonLabel>
          </RibbonButton>
        ) : null}
        <ProformaLink quoteId={p.quoteId} />
        <PriceRequestsLink quoteId={p.quoteId} />
      </RibbonGroup>
    </Ribbon>
  );
}
