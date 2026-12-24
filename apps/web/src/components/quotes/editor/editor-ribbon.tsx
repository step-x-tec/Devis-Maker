'use client';

import * as React from 'react';
import { Check, CircleCheck, Copy, FileDown, FileUp, Languages, LayoutTemplate, Printer, Send, Share2 } from 'lucide-react';
import { Ribbon, RibbonButton, RibbonGroup, ribbonItemClass } from '@devispro/ui';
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
          <Printer aria-hidden /> PDF / Imprimer
        </a>
        <RibbonButton onClick={p.onShare}>
          <Share2 aria-hidden /> WhatsApp
        </RibbonButton>
        {hasTranslation ? (
          <a href={`/devis/${p.quoteId}/print?lang=en`} target="_blank" rel="noopener" className={ribbonItemClass()}>
            <Printer aria-hidden /> Imprimer (EN)
          </a>
        ) : null}
        <RibbonButton onClick={p.onTranslate}>
          <Languages aria-hidden /> Traduire
          {p.translationStatus === 'current' ? <Check className="!size-3.5 text-emerald-500" aria-label="Traduction à jour" /> : null}
          {p.translationStatus === 'stale' ? <span className="rounded bg-amber-500/20 px-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">à revoir</span> : null}
        </RibbonButton>
      </RibbonGroup>

      {hasStep ? (
        <RibbonGroup>
          {p.canWrite && p.status === 'draft' ? (
            <RibbonButton onClick={p.onSent}>
              <Send aria-hidden /> Marquer envoyé
            </RibbonButton>
          ) : null}
          {p.canWrite && p.status === 'sent' ? (
            <RibbonButton primary onClick={p.onAccepted}>
              <CircleCheck aria-hidden /> Le client a accepté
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
            <Copy aria-hidden /> Dupliquer
          </RibbonButton>
        ) : null}
        {p.canWrite ? (
          <RibbonButton onClick={p.onSaveTemplate}>
            <LayoutTemplate aria-hidden /> Modèle
          </RibbonButton>
        ) : null}
        {p.canWrite && p.status !== 'accepted' ? (
          <RibbonButton onClick={p.onImport}>
            <FileUp aria-hidden /> Importer
          </RibbonButton>
        ) : null}
        {p.itemCount > 0 ? (
          <RibbonButton onClick={p.onExport}>
            <FileDown aria-hidden /> Exporter
          </RibbonButton>
        ) : null}
        <ProformaLink quoteId={p.quoteId} />
        <PriceRequestsLink quoteId={p.quoteId} />
      </RibbonGroup>
    </Ribbon>
  );
}
