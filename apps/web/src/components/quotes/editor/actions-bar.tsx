import { Check, Copy, Languages, LayoutTemplate, Printer } from 'lucide-react';
import { Button } from '@devispro/ui';
import type { TranslationStatus } from '../translation-status';

/** Autres actions du devis (le PDF et WhatsApp sont dans l'en-tête fixe) : version anglaise, duplication, modèle. Elles passent à la ligne : rien n'est caché. */
export function ActionsBar({
  quoteId,
  canWrite,
  translationStatus,
  duplicating,
  onTranslate,
  onDuplicate,
  onSaveTemplate,
}: {
  quoteId: string;
  canWrite: boolean;
  translationStatus: TranslationStatus;
  duplicating: boolean;
  onTranslate: () => void;
  onDuplicate: () => void;
  onSaveTemplate: () => void;
}) {
  const hasTranslation = translationStatus === 'current' || translationStatus === 'stale';
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-medium text-muted">Autres actions</span>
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
    </div>
  );
}
