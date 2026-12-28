'use client';

import * as React from 'react';
import { TriangleAlert } from 'lucide-react';
import { cn } from './cn';
import { Button, Input } from './primitives';
import { Dialog } from './overlays';
import { Picto } from './pictogram';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  /** Conséquences concrètes : ce qui disparaît, ce qui ne se rattrape pas. */
  children: React.ReactNode;
  /** Verbe précis sur le bouton (« Supprimer le chantier »), jamais « OK ». */
  confirmLabel: string;
  cancelLabel?: string;
  /** « danger » : irréversible (rouge, bande de chantier) · « warning » : à bien lire (ambre). */
  tone?: 'danger' | 'warning';
  loading?: boolean;
  error?: string | null;
  /** Action la plus lourde : le bouton ne s'active qu'après avoir tapé ce mot (ou ce nom). */
  typed?: { word: string; label?: string };
  /** Comparaison de la saisie avec le mot attendu (fournie par l'application : insensible à la casse et aux accents). */
  matches?: (input: string, word: string) => boolean;
}

const defaultMatches = (input: string, word: string) => input.trim().toLowerCase() === word.trim().toLowerCase();

/**
 * Confirmation avant une action irréversible. Choix de conception :
 *  - le focus démarre sur « Annuler » (ou sur le champ à taper) : un Entrée distrait ne détruit rien ;
 *  - le bouton porte le verbe exact de l'action ;
 *  - pendant l'envoi, la fenêtre ne se ferme pas (Échap et clic sur le fond ignorés).
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Annuler',
  tone = 'danger',
  loading = false,
  error,
  typed,
  matches = defaultMatches,
}: ConfirmDialogProps) {
  const [text, setText] = React.useState('');
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const id = React.useId();

  React.useEffect(() => {
    if (!open) return;
    setText('');
    // Après l'ouverture de la boîte native (son propre effet s'exécute après celui-ci)
    const t = window.setTimeout(() => (inputRef.current ?? cancelRef.current)?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open]);

  const ready = !typed || matches(text, typed.word);
  const danger = tone === 'danger';
  const Icon = TriangleAlert;

  const submit = () => {
    if (ready && !loading) onConfirm();
  };

  return (
    <Dialog open={open} onClose={() => (loading ? undefined : onClose())} title={title}>
      <div
        aria-hidden
        className={cn(
          '-mt-2 mb-4 h-1.5 rounded-sm',
          danger
            ? 'bg-[repeating-linear-gradient(135deg,var(--color-red-600)_0_10px,var(--color-ink)_10px_20px)]'
            : 'bg-[repeating-linear-gradient(135deg,var(--color-brand-600)_0_10px,var(--color-ink)_10px_20px)]',
        )}
      />
      <div className="flex gap-3">
        {danger ? <Picto name="alert" className="size-9 shrink-0" /> : <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-600" />}
        <div className="min-w-0 space-y-2 text-sm leading-relaxed text-ink">{children}</div>
      </div>

      {typed ? (
        <div className="mt-4 space-y-1.5">
          <label htmlFor={`${id}-typed`} className="block text-[13px] font-semibold">
            {typed.label ?? (
              <>
                Pour confirmer, tapez <span className="rounded-sm bg-ink/10 px-1.5 py-0.5 font-mono">{typed.word}</span>
              </>
            )}
          </label>
          <Input
            id={`${id}-typed`}
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submit();
              }
            }}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            aria-describedby={error ? `${id}-err` : undefined}
          />
        </div>
      ) : null}

      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-3 border-l-4 border-red-600 bg-red-600/10 px-3 py-2 text-sm text-red-800 dark:text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button ref={cancelRef} variant="secondary" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={submit} loading={loading} disabled={!ready}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
