'use client';

import * as React from 'react';
import { Button, Dialog, Field, Input, Select, cn, useToast } from '@devispro/ui';
import { QUOTE_STATUS_LABEL, friendlyError, templateSaveSchema, normalizeTyped } from '@devispro/core';
import { useQuotes, type QuoteRow } from '@/lib/queries';
import { useCreateEmptyTemplate, useSaveQuoteAsTemplate } from '@/lib/template-queries';
import { useTenant } from '../tenant-context';

type Mode = 'quote' | 'empty';

/** Crée un modèle : à partir d'un devis déjà élaboré (lignes, sous-détails, conditions) ou vide, à remplir ensuite. */
export function NewTemplateDialog({
  open,
  initialQuotes,
  onClose,
  onCreatedEmpty,
}: {
  open: boolean;
  initialQuotes: QuoteRow[];
  onClose: () => void;
  /** Un modèle vide vient d'être créé : l'écran ouvre directement son éditeur. */
  onCreatedEmpty: (id: string) => void;
}) {
  const { tenantId } = useTenant();
  const toast = useToast();
  const { data: quotes = [] } = useQuotes(tenantId, initialQuotes);
  const fromQuote = useSaveQuoteAsTemplate(tenantId);
  const empty = useCreateEmptyTemplate(tenantId);
  const [mode, setMode] = React.useState<Mode>('quote');
  const [filter, setFilter] = React.useState('');
  const [quoteId, setQuoteId] = React.useState('');
  const [name, setName] = React.useState('');
  const [nameTouched, setNameTouched] = React.useState(false);
  const [trade, setTrade] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const pending = fromQuote.isPending || empty.isPending;

  React.useEffect(() => {
    if (!open) return;
    setMode(quotes.length > 0 ? 'quote' : 'empty');
    setFilter('');
    setQuoteId('');
    setName('');
    setNameTouched(false);
    setTrade('');
    setError(null);
    // à l'ouverture seulement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const shown = React.useMemo(() => {
    const q = normalizeTyped(filter);
    return quotes.filter((x) => !q || normalizeTyped(`${x.number} ${x.title}`).includes(q)).slice(0, 200);
  }, [quotes, filter]);

  function pick(id: string) {
    setQuoteId(id);
    const q = quotes.find((x) => x.id === id);
    if (q && !nameTouched) setName(q.title);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const parsed = templateSaveSchema.safeParse({ name, trade });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Informations invalides');
    if (mode === 'quote' && !quoteId) return setError('Choisissez le devis à enregistrer.');
    setError(null);
    if (mode === 'quote') {
      fromQuote.mutate(
        { quoteId, ...parsed.data },
        {
          onSuccess: () => {
            toast.success('Modèle créé à partir du devis.');
            onClose();
          },
          onError: (err) => setError(friendlyError(err)),
        },
      );
    } else {
      empty.mutate(parsed.data, {
        onSuccess: (id) => {
          onClose();
          onCreatedEmpty(id);
        },
        onError: (err) => setError(friendlyError(err)),
      });
    }
  }

  return (
    <Dialog open={open} onClose={() => !pending && onClose()} title="Nouveau modèle">
      <form onSubmit={submit} noValidate className="space-y-3">
        <div role="tablist" aria-label="Origine du modèle" className="grid grid-cols-2 gap-2">
          {(
            [
              ['quote', 'Depuis un devis'],
              ['empty', 'Modèle vide'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn('h-11 border px-3 text-sm font-medium', mode === m ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-muted hover:text-ink')}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'quote' ? (
          <div className="space-y-2">
            <p className="text-xs text-muted">Reprend les lignes, les sous-détails de prix et les conditions. Le client, les dates et le numéro ne sont pas conservés. Le devis d’origine ne change pas.</p>
            {quotes.length === 0 ? (
              <p className="border border-dashed border-line px-3 py-4 text-center text-sm text-muted">Aucun devis pour l’instant : créez un modèle vide.</p>
            ) : (
              <>
                <Input aria-label="Rechercher un devis" placeholder="Rechercher un devis (numéro ou titre)" value={filter} onChange={(e) => setFilter(e.target.value)} />
                <Select aria-label="Devis à enregistrer" size={5} value={quoteId} onChange={(e) => pick(e.target.value)} className="h-40">
                  {shown.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.number} · {q.title} ({QUOTE_STATUS_LABEL[q.status]})
                    </option>
                  ))}
                </Select>
                {shown.length === 0 ? <p className="text-xs text-muted">Aucun devis ne correspond.</p> : null}
              </>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted">Un modèle vide s’ouvre dans l’éditeur : vous y ajoutez vos lignes habituelles (prestations, fournitures, quantités, prix).</p>
        )}

        <Field label="Nom du modèle" htmlFor="nt-name">
          <Input
            id="nt-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameTouched(true);
            }}
            maxLength={120}
            placeholder="Ex. Salle de bain complète"
            required
          />
        </Field>
        <Field label="Métier (facultatif)" htmlFor="nt-trade">
          <Input id="nt-trade" value={trade} onChange={(e) => setTrade(e.target.value)} maxLength={40} placeholder="Électricité, Gros œuvre…" />
        </Field>

        {error ? (
          <p role="alert" className="border-l-4 border-red-600 bg-red-600/10 px-3 py-2 text-sm text-red-800 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Annuler
          </Button>
          <Button type="submit" loading={pending}>
            {mode === 'quote' ? 'Créer le modèle' : 'Créer et modifier'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
