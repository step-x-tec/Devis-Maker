'use client';

import { Link2, Square, SquareCheckBig, Tags, X } from 'lucide-react';
import * as React from 'react';
import { Button, Dialog, Field, Input, Select, useToast } from '@devispro/ui';
import { MAX_REQUEST_LINES, defaultRequestLineIds, formatMoney, friendlyError, parseMarkup } from '@devispro/core';
import { useCreatePriceRequest } from '@/lib/price-request-queries';
import type { ShareInfo } from './share-link-dialog';

export interface RequestItem {
  id: string;
  kind: string;
  /** Acheté par le client : aucun prix à demander. */
  clientSupplied?: boolean;
  label: string;
  unit: string;
  qty: number;
  unit_price: number;
  hasBreakdown: boolean;
}

const DAYS = [3, 7, 14, 30, 60, 90];

/** Nouvelle demande de prix : fournisseur, lignes à chiffrer, validité du lien, marge et application automatique. */
export function RequestFormDialog({
  open,
  onClose,
  quoteId,
  currency,
  items,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  quoteId: string;
  currency: string;
  items: RequestItem[];
  onCreated: (info: ShareInfo) => void;
}) {
  const toast = useToast();
  const create = useCreatePriceRequest(quoteId);
  const articles = React.useMemo(() => items.filter((i) => i.kind === 'article' && !i.clientSupplied), [items]);
  const [supplier, setSupplier] = React.useState('');
  const [title, setTitle] = React.useState('Demande de prix');
  const [note, setNote] = React.useState('');
  const [days, setDays] = React.useState('14');
  const [markup, setMarkup] = React.useState('0');
  const [auto, setAuto] = React.useState(false);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  // Identifiant tiré une fois par ouverture : un double clic ne crée pas deux demandes
  const newId = React.useRef(crypto.randomUUID());

  React.useEffect(() => {
    if (!open) return;
    newId.current = crypto.randomUUID();
    setSupplier('');
    setTitle('Demande de prix');
    setNote('');
    setDays('14');
    setMarkup('0');
    setAuto(false);
    setPicked(new Set(defaultRequestLineIds(items).slice(0, MAX_REQUEST_LINES)));
    setErrors({});
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (supplier.trim().length < 1 || supplier.trim().length > 120) next.supplier = 'Indiquez le fournisseur (120 caractères au plus).';
    if (title.trim().length < 1 || title.trim().length > 160) next.title = "Indiquez l'intitulé (160 caractères au plus). Le fournisseur le verra : n'y mettez pas le nom de votre client.";
    if (note.length > 1000) next.note = '1000 caractères au plus.';
    const m = parseMarkup(markup);
    if (m === null) next.markup = 'Marge de 0 à 1000 %, 2 décimales au plus.';
    if (picked.size === 0) next.items = 'Choisissez au moins une ligne.';
    if (picked.size > MAX_REQUEST_LINES) next.items = `${MAX_REQUEST_LINES} lignes au plus par demande.`;
    if (Object.keys(next).length > 0) return setErrors(next);
    setErrors({});
    create.mutate(
      {
        id: newId.current,
        supplier: supplier.trim(),
        title: title.trim(),
        note: note.trim() || null,
        markup: m ?? 0,
        autoApply: auto,
        expiresDays: Number(days),
        items: articles.filter((a) => picked.has(a.id)).map((a) => a.id),
      },
      {
        onSuccess: (token) => {
          toast.success('Demande créée.');
          onCreated({ token, supplier: supplier.trim(), title: title.trim(), expiresAt: new Date(Date.now() + Number(days) * 86_400_000).toISOString() });
          onClose();
        },
        onError: (err) => setErrors({ form: friendlyError(err) }),
      },
    );
  }

  return (
    <Dialog open={open} onClose={onClose} icon={Tags} title="Nouvelle demande de prix" className="max-w-2xl">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fournisseur" htmlFor="rq-supplier" error={errors.supplier}>
            <Input id="rq-supplier" value={supplier} maxLength={120} onChange={(e) => setSupplier(e.target.value)} placeholder="Quincaillerie du Port" autoFocus />
          </Field>
          <Field label="Intitulé vu par le fournisseur" htmlFor="rq-title" error={errors.title}>
            <Input id="rq-title" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Message au fournisseur (facultatif)" htmlFor="rq-note" error={errors.note} className="sm:col-span-2">
            <textarea id="rq-note" value={note} rows={2} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Prix livrés sur chantier, validité 15 jours…" className="block w-full rounded-xl border border-line bg-surface px-3 py-2 text-base sm:text-sm" />
          </Field>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">
            Lignes à chiffrer <span className="font-normal text-muted">({picked.size} sur {articles.length})</span>
          </legend>
          {articles.length === 0 ? (
            <p className="text-sm text-muted">Ce devis n'a aucune ligne d'article. La main d'œuvre n'est pas envoyée aux fournisseurs.</p>
          ) : (
            <>
              <div className="flex gap-3 text-xs">
                <button type="button" className="inline-flex items-center gap-1.5 text-brand-700 underline dark:text-brand-300" onClick={() => setPicked(new Set(articles.slice(0, MAX_REQUEST_LINES).map((a) => a.id)))}>
                  <SquareCheckBig className="size-3.5" aria-hidden />
                  Tout cocher
                </button>
                <button type="button" className="inline-flex items-center gap-1.5 text-brand-700 underline dark:text-brand-300" onClick={() => setPicked(new Set())}>
                  <Square className="size-3.5" aria-hidden />
                  Tout décocher
                </button>
              </div>
              <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
                {articles.map((a) => (
                  <li key={a.id}>
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2 text-sm hover:bg-black/5 dark:hover:bg-white/5">
                      <input type="checkbox" checked={picked.has(a.id)} onChange={() => toggle(a.id)} className="mt-1 size-4 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words">{a.label}</span>
                        <span className="block text-xs text-muted">
                          {a.qty} {a.unit} · {a.unit_price > 0 ? `votre prix actuel ${formatMoney(a.unit_price, currency)}` : 'sans prix'}
                          {a.hasBreakdown ? ' · sous-détail remplacé à l’application' : ''}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          {errors.items ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {errors.items}
            </p>
          ) : null}
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Validité du lien" htmlFor="rq-days">
            <Select id="rq-days" value={days} onChange={(e) => setDays(e.target.value)}>
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d} jours
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Marge ajoutée (%)" htmlFor="rq-markup" error={errors.markup} hint="Sur le prix du fournisseur, à l'application.">
            <Input id="rq-markup" inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} />
          </Field>
          <label className="flex items-start gap-2 self-end rounded-xl border border-line px-3 py-2 text-sm">
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="mt-1 size-4 shrink-0" />
            <span>
              Appliquer au devis dès la réponse
              <span className="block text-xs text-muted">Sinon vous vérifiez d'abord.</span>
            </span>
          </label>
        </div>

        {errors.form ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {errors.form}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button icon={Link2} type="submit" loading={create.isPending} disabled={articles.length === 0}>
            Créer et obtenir le lien
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
