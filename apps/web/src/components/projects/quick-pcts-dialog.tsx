'use client';

import { Percent, RotateCcw, Save, X } from 'lucide-react';
import * as React from 'react';
import { Button, Dialog, Field, Input } from '@devispro/ui';
import { DEFAULT_QUICK_PCTS, MAX_QUICK_PCTS, parseQuickPcts } from '@devispro/core';

/** Choix des boutons de raccourci d'avancement du chantier (1 à 8 pourcentages). */
export function QuickPctsDialog({
  open,
  current,
  onClose,
  onSave,
}: {
  open: boolean;
  current: readonly number[];
  onClose: () => void;
  /** `null` = revenir aux boutons par défaut. */
  onSave: (value: number[] | null) => void;
}) {
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setText(current.join(', '));
      setError(null);
    }
    // à l'ouverture seulement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const parsed = parseQuickPcts(text);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!parsed.ok) return setError(parsed.error);
    onSave(parsed.value.join() === DEFAULT_QUICK_PCTS.join() ? null : parsed.value);
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} icon={Percent} title="Boutons d'avancement">
      <form onSubmit={submit} noValidate className="space-y-3">
        <p className="text-sm text-muted">Les boutons proposés sur chaque ligne de ce chantier. Choisissez ceux qui correspondent à votre façon de travailler (1 à {MAX_QUICK_PCTS}).</p>
        <Field label="Pourcentages" htmlFor="qp-text" error={error} hint="Séparés par des virgules ou des espaces, ex. 10, 30, 60, 90">
          <Input id="qp-text" value={text} onChange={(e) => (setText(e.target.value), setError(null))} inputMode="decimal" autoComplete="off" autoFocus />
        </Field>
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Aperçu des boutons">
          {parsed.ok ? (
            parsed.value.map((v) => (
              <span key={v} className="inline-flex h-9 min-w-12 items-center justify-center border border-line px-3 text-sm font-medium tabular-nums">
                {v === 100 ? 'Fait' : `${v} %`}
              </span>
            ))
          ) : (
            <span className="text-xs text-muted">{parsed.error}</span>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-between">
          <Button variant="ghost" icon={RotateCcw} onClick={() => (setText(DEFAULT_QUICK_PCTS.join(', ')), setError(null))}>
            Valeurs par défaut
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button icon={X} variant="secondary" onClick={onClose}>
              Annuler
            </Button>
            <Button icon={Save} type="submit" disabled={!parsed.ok}>
              Enregistrer
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
