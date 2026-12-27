'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { FilePlus2, LayoutTemplate, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Select, useToast } from '@devispro/ui';
import { countryByCode, friendlyError, parseBreakdown } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { ConfirmDialog } from '../confirm-dialog';
import { useClients, type ClientRow, type QuoteRow, type TemplateRow } from '@/lib/queries';
import { fetchTemplateItems, useCreateQuoteFromLines, useDeleteTemplate, useTemplateCounts, useTemplates, type NewQuoteLine } from '@/lib/template-queries';
import { NewTemplateDialog } from './new-template-dialog';
import { TemplateEditor } from './template-editor';
import { useCreateIntent } from '@/lib/use-create-intent';


export function TemplatesView({
  initialTemplates,
  initialClients,
  initialQuotes,
}: {
  initialTemplates: TemplateRow[];
  initialClients: ClientRow[];
  initialQuotes: QuoteRow[];
}) {
  const { tenantId, userId, currency, country, canWrite } = useTenant();
  const router = useRouter();
  const toast = useToast();
  const { data: own = [] } = useTemplates(tenantId, initialTemplates);
  const { data: clients = [] } = useClients(tenantId, initialClients);
  const create = useCreateQuoteFromLines(tenantId, userId, currency, countryByCode(country).defaultTva);
  const remove = useDeleteTemplate(tenantId);

  const [choice, setChoice] = React.useState<TemplateRow | null>(null);
  const [deleting, setDeleting] = React.useState<TemplateRow | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [titleError, setTitleError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  useCreateIntent(() => setCreating(true), canWrite);
  const counts = useTemplateCounts(tenantId, own.map((t) => t.id).join(',')).data;
  const editing = own.find((t) => t.id === editingId) ?? null;
  const defaultName = choice?.name ?? '';

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!choice || busy) return;
    const f = new FormData(e.currentTarget);
    const title = String(f.get('title') ?? '').trim();
    if (!title) return setTitleError('Titre requis');
    if (title.length > 200) return setTitleError('200 caractères au plus');
    setTitleError(null);
    setBusy(true);
    try {
      const items = await fetchTemplateItems(choice.id);
      const lines: NewQuoteLine[] = items.map((i) => ({ label: i.label, unit: i.unit, qty: Number(i.qty), unit_price: Number(i.unit_price), breakdown: parseBreakdown(i.breakdown), kind: i.kind, pct: i.pct == null ? null : Number(i.pct), section: i.section }));
      const notes = choice.notes;
      const id = await create.mutateAsync({ title, client_id: String(f.get('client_id') ?? '') || null, notes, lines });
      router.push(`/devis/${id}`);
    } catch (err) {
      toast.error(friendlyError(err));
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        icon={LayoutTemplate}
        title="Modèles"
        description="Vos devis types : enregistrez un devis déjà élaboré, puis démarrez le suivant en un clic."
        actions={
          canWrite ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden /> Nouveau modèle
            </Button>
          ) : undefined
        }
      />

      {own.length === 0 ? (
        <EmptyState
          art="templates"
          title="Aucun modèle pour l’instant"
          description="Créez un modèle à partir d’un de vos devis (lignes, sous-détails de prix et conditions sont conservés), ou composez-en un de zéro. Rien n’est préinstallé : vos modèles reflètent vos prix et votre façon de travailler."
          action={
            canWrite ? (
              <Button onClick={() => setCreating(true)}>
                <Plus className="size-4" aria-hidden /> Créer mon premier modèle
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2" aria-label="Mes modèles">
          {own.map((t) => {
            const n = counts?.get(t.id);
            return (
              <li key={t.id}>
                <Card className="flex h-full flex-col justify-between gap-3 border-l-4 border-l-brand-600 p-4">
                  <div className="min-w-0">
                    {t.trade ? <Badge>{t.trade}</Badge> : null}
                    <p className="mt-1.5 flex items-center gap-2 truncate font-medium">
                      <LayoutTemplate className="size-4 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden />
                      <span className="truncate">{t.name}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">{n === undefined ? ' ' : n === 0 ? 'Aucune ligne' : `${n} ligne${n > 1 ? 's' : ''}`}</p>
                  </div>
                  {canWrite ? (
                    <div className="flex items-center gap-1.5">
                      <Button icon={FilePlus2} className="flex-1" onClick={() => setChoice(t)} disabled={n === 0}>
                        Utiliser
                      </Button>
                      <Button variant="secondary" onClick={() => setEditingId(t.id)} aria-label={`Modifier ${t.name}`}>
                        <Pencil className="size-4" aria-hidden /> <span className="hidden sm:inline">Modifier</span>
                      </Button>
                      <button type="button" onClick={() => setDeleting(t)} aria-label={`Supprimer ${t.name}`} className="grid size-11 place-items-center rounded-lg text-red-600 hover:bg-red-500/10 sm:size-10">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <NewTemplateDialog open={creating} initialQuotes={initialQuotes} onClose={() => setCreating(false)} onCreatedEmpty={setEditingId} />
      <TemplateEditor template={editing} onClose={() => setEditingId(null)} />

      <Dialog open={choice !== null} onClose={() => !busy && setChoice(null)} icon={FilePlus2} title="Nouveau devis depuis un modèle">
        <form key={defaultName} onSubmit={submit} noValidate className="space-y-3">
          <Field label="Titre du devis" htmlFor="t-title" error={titleError}>
            <Input id="t-title" name="title" defaultValue={defaultName} maxLength={200} autoFocus required />
          </Field>
          <Field label="Client" htmlFor="t-client">
            <Select id="t-client" name="client_id" defaultValue="">
              <option value="">— Sans client pour l'instant —</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button icon={X} variant="secondary" onClick={() => setChoice(null)} disabled={busy}>
              Annuler
            </Button>
            <Button icon={FilePlus2} type="submit" loading={busy}>
              Créer le devis
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Supprimer le modèle ?"
        confirmLabel="Supprimer le modèle"
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onError: (err) => toast.error(friendlyError(err)) });
          setDeleting(null);
        }}
      >
        <p>
          <strong>{deleting?.name}</strong> sera supprimé avec toutes ses lignes.
        </p>
        <p className="text-muted">Les devis déjà créés ne sont pas modifiés.</p>
      </ConfirmDialog>
    </>
  );
}
