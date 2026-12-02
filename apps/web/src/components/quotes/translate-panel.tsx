'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Languages, Loader2, Printer, Sparkles } from 'lucide-react';
import { Badge, Button, Dialog, Input, Textarea, cn, useToast } from '@devispro/ui';
import {
  FLAG_LABEL,
  friendlyError,
  memoryKey,
  sourceHash,
  translateUnit,
  type TranslationContent,
  type TranslationFlag,
  type TranslationSource,
} from '@devispro/core';
import { useTenant } from '../tenant-context';
import { keys, useAiCredits, useCatalog, useQuoteTranslation, type LoadedTranslation } from '@/lib/queries';
import { supabaseBrowser } from '@/lib/supabase/client';

/** Empreinte du texte actuel du devis (recalculée à chaque modification de titre, conditions ou désignations). */
export function useSourceHash(source: TranslationSource): string | null {
  const [hash, setHash] = React.useState<string | null>(null);
  const key = JSON.stringify([source.title, source.notes, source.items.map((i) => [i.label, i.unit])]);
  React.useEffect(() => {
    let alive = true;
    const [title, notes, items] = JSON.parse(key) as [string, string | null, Array<[string, string]>];
    void sourceHash({ title, notes, items: items.map(([label, unit]) => ({ id: '', label, unit })) }).then((h) => {
      if (alive) setHash(h);
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return hash;
}

export type TranslationStatus = 'loading' | 'none' | 'current' | 'stale';

export function translationStatus(t: LoadedTranslation | null | undefined, hash: string | null, loading: boolean): TranslationStatus {
  if (loading) return 'loading';
  if (!t) return 'none';
  if (!hash) return 'loading';
  return t.row.source_hash === hash ? 'current' : 'stale';
}

interface Props {
  open: boolean;
  onClose: () => void;
  quoteId: string;
  source: TranslationSource;
  hash: string | null;
  /** Attend que toutes les modifications du devis soient enregistrées (le serveur lit la base, pas l'écran). */
  beforeRun: () => Promise<void>;
}

export function TranslatePanel(props: Props) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title="Traduction en anglais" className="w-[min(96vw,56rem)] max-h-[92dvh] overflow-y-auto">
      <PanelBody {...props} />
    </Dialog>
  );
}

function PanelBody({ quoteId, source, hash, beforeRun, onClose }: Props) {
  const { tenantId, canWrite } = useTenant();
  const toast = useToast();
  const qc = useQueryClient();
  const { data: translation, isLoading } = useQuoteTranslation(quoteId);
  const { data: credits } = useAiCredits(tenantId);
  const { data: catalog = [] } = useCatalog(tenantId);

  const [running, setRunning] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [memorize, setMemorize] = React.useState(true);
  const [draft, setDraft] = React.useState<TranslationContent | null>(null);
  const [dirty, setDirty] = React.useState(false);

  const stamp = translation?.row.updated_at;
  React.useEffect(() => {
    setDraft(translation?.content ?? null);
    setDirty(false);
    // On ne réinitialise le brouillon que lorsque la traduction enregistrée change (nouvelle traduction ou enregistrement)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);

  const status = translationStatus(translation, hash, isLoading);
  const noCredit = credits !== undefined && credits.remaining !== null && credits.remaining <= 0;

  async function run() {
    if (running) return;
    if (dirty && !window.confirm('Vos corrections non enregistrées seront remplacées par une nouvelle traduction. Continuer ?')) return;
    setRunning(true);
    try {
      await beforeRun();
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quoteId, lang: 'en' }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; stats?: { flagged: number } };
      if (!res.ok) throw new Error(json.error ?? 'ai_unavailable');
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.translation(quoteId) }),
        qc.invalidateQueries({ queryKey: keys.aiCredits(tenantId) }),
      ]);
      const n = json.stats?.flagged ?? 0;
      if (n > 0) toast.info(`Traduction terminée : ${n} élément${n > 1 ? 's' : ''} à vérifier.`);
      else toast.success('Traduction terminée. Relisez-la avant de l’envoyer.');
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setRunning(false);
    }
  }

  /* ── Édition ── */
  const byId = React.useMemo(() => new Map((draft?.items ?? []).map((i) => [i.id, i])), [draft]);

  function setItem(id: string, unit: string, label: string) {
    setDraft((d) => {
      if (!d) return d;
      const exists = d.items.some((i) => i.id === id);
      const items = exists
        ? d.items.map((i) => (i.id === id ? { ...i, label, flag: undefined, from: 'manual' as const } : i))
        : [...d.items, { id, label, unit: translateUnit(unit), from: 'manual' as const }];
      return { ...d, items };
    });
    setDirty(true);
  }

  async function save() {
    if (!draft || !hash) return;
    setSaving(true);
    try {
      const content: TranslationContent = {
        title: draft.title.trim() || source.title,
        notes: source.notes && source.notes.trim() ? (draft.notes ?? '').trim() || source.notes : null,
        ...(draft.title_flag && !dirty ? { title_flag: draft.title_flag } : {}),
        items: source.items.map((it) => {
          const t = byId.get(it.id);
          return { id: it.id, label: (t?.label ?? '').trim(), unit: translateUnit(it.unit), ...(t?.from ? { from: t.from } : {}) };
        }),
      };
      const sb = supabaseBrowser();
      const { error } = await sb
        .from('quote_translations')
        .update({ content, source_hash: hash, reviewed: true })
        .eq('quote_id', quoteId)
        .eq('lang', 'en');
      if (error) throw new Error(error.message);

      // Mémoire de traduction : les désignations relues alimentent la bibliothèque d'articles
      if (memorize) {
        const labelByKey = new Map(content.items.map((i, k) => [memoryKey(source.items[k]!.label, source.items[k]!.unit), i.label]));
        const updates = catalog.filter((c) => {
          const en = labelByKey.get(memoryKey(c.label, c.unit));
          return en && en !== c.label_en;
        });
        await Promise.all(
          updates.map((c) => sb.from('catalog_items').update({ label_en: labelByKey.get(memoryKey(c.label, c.unit)) ?? null }).eq('id', c.id)),
        );
        if (updates.length > 0) await qc.invalidateQueries({ queryKey: keys.catalog(tenantId) });
      }
      await qc.invalidateQueries({ queryKey: keys.translation(quoteId) });
      toast.success('Traduction enregistrée et marquée comme relue.');
      onClose();
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSaving(false);
    }
  }

  /* ── Rendu ── */
  const creditsText =
    credits === undefined
      ? null
      : credits.limit === null
        ? 'Traductions illimitées sur votre plan.'
        : credits.limit === 0
          ? "Votre plan ne comprend pas la traduction automatique."
          : `${credits.remaining} traduction${(credits.remaining ?? 0) > 1 ? 's' : ''} restante${(credits.remaining ?? 0) > 1 ? 's' : ''} ce mois-ci (sur ${credits.limit}).`;

  const missing = source.items.filter((it) => !(byId.get(it.id)?.label ?? '').trim()).length;
  const flagged = draft ? draft.items.filter((i) => i.flag && source.items.some((s) => s.id === i.id)).length + (draft.title_flag ? 1 : 0) + (draft.notes_flag ? 1 : 0) : 0;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-black/[0.02] p-3 text-sm dark:bg-white/[0.03]">
        <p>
          <strong>Comment ça marche.</strong> Le titre, les conditions et les désignations sont traduits avec les <em>vraies appellations du métier</em> (glossaire BTP + vos termes imposés + vos articles déjà traduits), pas mot à mot. Les chiffres et les unités sont contrôlés automatiquement. <strong>Relisez toujours</strong> avant d'envoyer au client.
        </p>
        <p className="mt-1.5 text-xs text-muted">
          Confidentialité : le texte du devis (titre, conditions, désignations — jamais les coordonnées du client) est envoyé au service d'IA Groq pour être traduit.
        </p>
        {creditsText ? <p className="mt-1.5 text-xs font-medium">{creditsText}</p> : null}
      </div>

      {status === 'stale' ? (
        <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm" role="status">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
          <span>
            Le devis a changé depuis la traduction{missing > 0 ? ` (${missing} ligne${missing > 1 ? 's' : ''} sans traduction)` : ''}. Retraduisez, ou complétez à la main puis enregistrez.
          </span>
        </p>
      ) : null}

      {isLoading ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Chargement…
        </p>
      ) : null}

      {!isLoading && !draft ? (
        <div className="py-6 text-center">
          <Languages className="mx-auto mb-3 size-9 text-brand-600" aria-hidden />
          <p className="mb-4 text-sm text-muted">Aucune traduction pour ce devis.</p>
          {canWrite ? (
            <Button onClick={run} loading={running} disabled={noCredit}>
              <Sparkles className="size-4" aria-hidden /> Traduire en anglais (1 crédit)
            </Button>
          ) : (
            <p className="text-sm text-muted">Vous n'avez pas le droit de traduire ce devis.</p>
          )}
          {noCredit ? (
            <p className="mt-3 text-sm">
              <Link href="/licence" className="font-medium text-brand-600 underline">Voir les plans</Link> pour obtenir des crédits de traduction.
            </p>
          ) : null}
        </div>
      ) : null}

      {running ? (
        <p className="flex items-center gap-2 text-sm text-muted" aria-live="polite">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Traduction en cours… (jusqu'à une minute pour un long devis)
        </p>
      ) : null}

      {draft ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {translation?.row.reviewed && !dirty && status === 'current' ? (
              <Badge tone="success"><CheckCircle2 className="mr-1 size-3.5" aria-hidden /> Relue</Badge>
            ) : (
              <Badge tone="warning">À relire</Badge>
            )}
            {flagged > 0 ? <Badge tone="danger">{flagged} à vérifier</Badge> : null}
            {translation?.row.model ? <span className="text-xs text-muted">Modèle : {translation.row.model}</span> : null}
          </div>

          <section className="space-y-3">
            <Row label="Titre" fr={source.title} flag={draft.title_flag}>
              <Input
                aria-label="Titre en anglais"
                value={draft.title}
                disabled={!canWrite}
                onChange={(e) => {
                  setDraft({ ...draft, title: e.target.value, title_flag: undefined });
                  setDirty(true);
                }}
              />
            </Row>
            {source.notes ? (
              <Row label="Conditions" fr={source.notes} flag={draft.notes_flag}>
                <Textarea
                  aria-label="Conditions en anglais"
                  rows={Math.min(8, Math.max(3, (draft.notes ?? '').split('\n').length + 1))}
                  value={draft.notes ?? ''}
                  disabled={!canWrite}
                  onChange={(e) => {
                    setDraft({ ...draft, notes: e.target.value, notes_flag: undefined });
                    setDirty(true);
                  }}
                />
              </Row>
            ) : null}
            {source.items.map((it, k) => {
              const t = byId.get(it.id);
              return (
                <Row key={it.id} label={`Ligne ${k + 1} · ${translateUnit(it.unit)}`} fr={it.label} flag={t?.flag} missing={!(t?.label ?? '').trim()}>
                  <Input
                    aria-label={`Ligne ${k + 1} en anglais`}
                    value={t?.label ?? ''}
                    placeholder="(pas de traduction : le français sera imprimé)"
                    disabled={!canWrite}
                    onChange={(e) => setItem(it.id, it.unit, e.target.value)}
                  />
                </Row>
              );
            })}
          </section>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 size-4" checked={memorize} onChange={(e) => setMemorize(e.target.checked)} disabled={!canWrite} />
            <span>Mémoriser ces traductions pour les articles de ma bibliothèque (réutilisées telles quelles, sans nouveau crédit).</span>
          </label>

          <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-5 py-3">
            <div className="flex flex-wrap gap-2">
              {canWrite ? (
                <Button variant="secondary" onClick={run} loading={running} disabled={noCredit}>
                  <Sparkles className="size-4" aria-hidden /> Retraduire (1 crédit)
                </Button>
              ) : null}
              <a href={`/devis/${quoteId}/print?lang=en`} target="_blank" rel="noopener">
                <Button variant="secondary">
                  <Printer className="size-4" aria-hidden /> Aperçu / imprimer
                </Button>
              </a>
            </div>
            {canWrite ? (
              <Button onClick={save} loading={saving} disabled={!hash}>
                Enregistrer (relue)
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Row({
  label,
  fr,
  flag,
  missing,
  children,
}: {
  label: string;
  fr: string;
  flag?: TranslationFlag | undefined;
  missing?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('rounded-xl border p-3', flag ? 'border-amber-500/60 bg-amber-500/5' : missing ? 'border-dashed border-line' : 'border-line')}>
      <p className="mb-1 text-xs font-medium text-muted">{label}</p>
      <p className="mb-2 whitespace-pre-wrap text-sm">{fr}</p>
      {children}
      {flag ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300" role="status">
          <AlertTriangle className="size-3.5" aria-hidden /> {FLAG_LABEL[flag]} — vérifiez ce texte.
        </p>
      ) : null}
    </div>
  );
}
