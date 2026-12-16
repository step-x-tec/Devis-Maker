'use client';

import * as React from 'react';
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { Button, Dialog, Field, Input, Textarea, useToast } from '@devispro/ui';
import { friendlyError, formatMoney, templateEditSchema, templateLineSchema } from '@devispro/core';
import { fetchTemplateItems, useSaveTemplateEdit, type TemplateEditLine } from '@/lib/template-queries';
import type { TemplateRow } from '@/lib/queries';
import { useTenant } from '../tenant-context';

const MAX_LINES = 200;

/** Éditeur d'un modèle personnel : nom, métier, conditions et lignes (désignation, quantité, unité, prix). */
export function TemplateEditor({ template, onClose }: { template: TemplateRow | null; onClose: () => void }) {
  const { tenantId, currency } = useTenant();
  const toast = useToast();
  const save = useSaveTemplateEdit(tenantId);
  const [name, setName] = React.useState('');
  const [trade, setTrade] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [lines, setLines] = React.useState<TemplateEditLine[]>([]);
  const [removed, setRemoved] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!template) return;
    setName(template.name);
    setTrade(template.trade ?? '');
    setNotes(template.notes ?? '');
    setLines([]);
    setRemoved([]);
    setError(null);
    setLoading(true);
    let cancelled = false;
    fetchTemplateItems(template.id)
      .then((items) => {
        if (cancelled) return;
        setLines(
          items.map((i) => ({
            id: i.id,
            label: i.label,
            unit: i.unit,
            qty: Number(i.qty),
            unit_price: Number(i.unit_price),
            kind: i.kind,
            pct: i.pct == null ? null : Number(i.pct),
            persisted: true,
          })),
        );
      })
      .catch((e) => !cancelled && setError(friendlyError(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [template]);

  const patch = (id: string, p: Partial<TemplateEditLine>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...p } : l)));
  const remove = (l: TemplateEditLine) => {
    setLines((ls) => ls.filter((x) => x.id !== l.id));
    if (l.persisted) setRemoved((r) => [...r, l.id]);
  };
  const add = () =>
    setLines((ls) => (ls.length >= MAX_LINES ? ls : [...ls, { id: crypto.randomUUID(), label: '', unit: 'u', qty: 1, unit_price: 0, kind: 'article', pct: null, persisted: false }]));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!template || save.isPending) return;
    const head = templateEditSchema.safeParse({ name, trade, notes });
    if (!head.success) return setError(head.error.issues[0]?.message ?? 'Informations invalides');
    for (const [i, l] of lines.entries()) {
      const r = templateLineSchema.safeParse(l);
      if (!r.success) return setError(`Ligne ${i + 1} : ${r.error.issues[0]?.message ?? 'invalide'}`);
    }
    setError(null);
    save.mutate(
      { templateId: template.id, head: head.data, lines, removedIds: removed },
      {
        onSuccess: () => {
          toast.success('Modèle enregistré.');
          onClose();
        },
        onError: (err) => setError(friendlyError(err)),
      },
    );
  }

  return (
    <Dialog open={template !== null} onClose={() => !save.isPending && onClose()} icon={Pencil} title="Modifier le modèle" className="sm:max-w-3xl">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <Field label="Nom du modèle" htmlFor="te-name">
            <Input id="te-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
          </Field>
          <Field label="Métier (facultatif)" htmlFor="te-trade">
            <Input id="te-trade" value={trade} onChange={(e) => setTrade(e.target.value)} maxLength={40} placeholder="Électricité…" />
          </Field>
        </div>

        <section aria-label="Lignes du modèle" className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">
              Lignes <span className="font-normal text-muted">({lines.length})</span>
            </h3>
            <Button size="sm" variant="secondary" onClick={add} disabled={lines.length >= MAX_LINES || loading}>
              <Plus className="size-4" aria-hidden /> Ajouter une ligne
            </Button>
          </div>
          {loading ? <p className="py-6 text-center text-sm text-muted">Chargement…</p> : null}
          {!loading && lines.length === 0 ? <p className="border border-dashed border-line px-3 py-6 text-center text-sm text-muted">Aucune ligne. Ajoutez les prestations et fournitures habituelles.</p> : null}
          <ul className="space-y-2">
            {lines.map((l, i) => (
              <li key={l.id} className="grid grid-cols-[1fr_auto] items-center gap-2 border border-line p-2.5 sm:grid-cols-[1fr_5rem_5rem_7.5rem_auto]">
                <Input aria-label={`Désignation de la ligne ${i + 1}`} value={l.label} onChange={(e) => patch(l.id, { label: e.target.value })} maxLength={300} placeholder="Désignation" className="col-span-2 sm:col-span-1" />
                <Input aria-label="Quantité" inputMode="decimal" value={String(l.qty)} onChange={(e) => patch(l.id, { qty: e.target.value === '' ? 0 : Number(e.target.value.replace(',', '.')) })} />
                <Input aria-label="Unité" value={l.unit} onChange={(e) => patch(l.id, { unit: e.target.value })} maxLength={20} />
                {l.pct != null ? (
                  <p className="px-1 text-xs text-muted">{l.pct.toLocaleString('fr-FR')} % des articles</p>
                ) : (
                  <Input aria-label={`Prix unitaire (${currency})`} inputMode="decimal" value={String(l.unit_price)} onChange={(e) => patch(l.id, { unit_price: e.target.value === '' ? 0 : Number(e.target.value.replace(',', '.')) })} title={formatMoney(l.qty * l.unit_price, currency)} />
                )}
                <button type="button" onClick={() => remove(l)} aria-label={`Retirer la ligne ${l.label || i + 1}`} className="grid size-11 place-items-center rounded-lg text-red-600 hover:bg-red-500/10 sm:size-9">
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <Field label="Conditions (reprises dans le devis)" htmlFor="te-notes">
          <Textarea id="te-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={4000} />
        </Field>

        {error ? (
          <p role="alert" className="border-l-4 border-red-600 bg-red-600/10 px-3 py-2 text-sm text-red-800 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button icon={X} variant="secondary" onClick={onClose} disabled={save.isPending}>
            Fermer
          </Button>
          <Button icon={Save} type="submit" loading={save.isPending} disabled={loading}>
            Enregistrer le modèle
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
