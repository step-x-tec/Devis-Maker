import { Check, Copy, Languages, LayoutTemplate, Printer, Share2 } from 'lucide-react';
import { Button } from '@devispro/ui';
import type { TranslationStatus } from '../translation-status';

/** Barre d'actions du devis : impression (FR/EN), traduction, duplication, partage WhatsApp. */
export function ActionsBar({
  quoteId,
  canWrite,
  translationStatus,
  duplicating,
  onTranslate,
  onDuplicate,
  onSaveTemplate,
  onShare,
}: {
  quoteId: string;
  canWrite: boolean;
  translationStatus: TranslationStatus;
  duplicating: boolean;
  onTranslate: () => void;
  onDuplicate: () => void;
  onSaveTemplate: () => void;
  onShare: () => void;
}) {
  const hasTranslation = translationStatus === 'current' || translationStatus === 'stale';
  return (
    <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0 [&_button]:whitespace-nowrap">
      <a href={`/devis/${quoteId}/print`} target="_blank" rel="noopener">
        <Button variant="secondary" size="sm">
          <Printer className="size-4" aria-hidden /> PDF / Imprimer
        </Button>
      </a>
      {hasTranslation ? (
        <a href={`/devis/${quoteId}/print?lang=en`} target="_blank" rel="noopener">
          <Button variant="secondary" size="sm">
            <Printer className="size-4" aria-hidden /> Imprimer (EN)
          </Button>
        </a>
      ) : null}
      <Button variant="secondary" size="sm" onClick={onTranslate}>
        <Languages className="size-4" aria-hidden /> Traduire en anglais
        {translationStatus === 'current' ? <Check className="size-3.5 text-emerald-500" aria-label="Traduction à jour" /> : null}
        {translationStatus === 'stale' ? <span className="rounded bg-amber-500/20 px-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300">à revoir</span> : null}
      </Button>
      {canWrite ? (
        <Button variant="secondary" size="sm" onClick={onDuplicate} loading={duplicating}>
          <Copy className="size-4" aria-hidden /> Dupliquer
        </Button>
      ) : null}
      {canWrite ? (
        <Button variant="secondary" size="sm" onClick={onSaveTemplate}>
          <LayoutTemplate className="size-4" aria-hidden /> Enregistrer comme modèle
        </Button>
      ) : null}
      <Button variant="secondary" size="sm" onClick={onShare}>
        <Share2 className="size-4" aria-hidden /> WhatsApp
      </Button>
    </div>
  );
}
