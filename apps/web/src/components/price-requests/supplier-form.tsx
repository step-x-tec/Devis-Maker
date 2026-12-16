'use client';

import * as React from 'react';
import { CheckCircle2, MessageSquarePlus, Send } from 'lucide-react';
import { Button, Field, Input } from '@devispro/ui';
import { buildRfqAnswer, formatDate, formatMoney, friendlyError, parseSupplierPrice, type RfqOpenView } from '@devispro/core';
import { supabaseBrowser } from '@/lib/supabase/client';

/**
 * Page du fournisseur (sans compte). Il voit les désignations, quantités et unités ; il saisit ses prix unitaires puis valide UNE fois.
 * Ses prix sont envoyés tels quels à la base (`rfq_submit`) qui vérifie le jeton, la date limite et chaque valeur.
 */
export function SupplierForm({ token, view }: { token: string; view: RfqOpenView }) {
  const done = view.state === 'submitted';
  const [prices, setPrices] = React.useState<Record<string, string>>(() => Object.fromEntries(view.lines.map((l) => [l.id, l.price === null ? '' : String(l.price)])));
  const [notes, setNotes] = React.useState<Record<string, string>>(() => Object.fromEntries(view.lines.map((l) => [l.id, l.note ?? ''])));
  const [name, setName] = React.useState(view.responder_name ?? '');
  const [comment, setComment] = React.useState(view.responder_comment ?? '');
  const [validUntil, setValidUntil] = React.useState(view.offer_valid_until ?? '');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [sending, setSending] = React.useState(false);
  const [sent, setSent] = React.useState(done);
  const [openNote, setOpenNote] = React.useState<Set<string>>(new Set());

  const money = (n: number) => formatMoney(n, view.currency);
  const total = view.lines.reduce((sum, l) => {
    const p = parseSupplierPrice(prices[l.id] ?? '');
    return typeof p === 'number' ? sum + Math.round(p * l.qty * 100) / 100 : sum;
  }, 0);
  const priced = view.lines.filter((l) => typeof parseSupplierPrice(prices[l.id] ?? '') === 'number').length;
  const readOnly = sent;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (name.trim().length < 1 || name.trim().length > 120) next.name = 'Indiquez votre nom ou celui de votre société.';
    if (comment.length > 1000) next.comment = '1000 caractères au plus.';
    const answer = buildRfqAnswer(view.lines.map((l) => ({ id: l.id, price: prices[l.id] ?? '', note: notes[l.id] ?? '' })));
    if (!answer.ok) {
      Object.assign(next, answer.errors);
      if (answer.form) next.form = answer.form;
    }
    if (Object.keys(next).length > 0 || !answer.ok) return setErrors(next);
    setErrors({});
    setSending(true);
    const { error } = await supabaseBrowser().rpc('rfq_submit', {
      p_token: token,
      p_prices: answer.prices,
      p_name: name.trim(),
      p_comment: comment.trim() || null,
      p_valid_until: validUntil || null,
    });
    setSending(false);
    if (error) return setErrors({ form: friendlyError(error) });
    setSent(true);
    window.scrollTo({ top: 0 });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <header className="space-y-1">
        <p className="text-sm font-medium text-muted">{view.company.name ?? 'Une entreprise'} vous demande vos prix</p>
        <h1 className="text-xl font-semibold">{view.title}</h1>
        {view.note ? <p className="whitespace-pre-line rounded-xl bg-black/5 px-3 py-2 text-sm dark:bg-white/5">{view.note}</p> : null}
        {!sent ? (
          <p className="text-xs text-muted">
            Indiquez votre <strong>prix unitaire</strong> en {view.currency} pour chaque ligne, puis validez. Les lignes laissées vides seront ignorées. Lien valable jusqu'au {formatDate(view.expires_at)}.
          </p>
        ) : null}
      </header>

      {sent ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-600/30 bg-emerald-500/10 p-4 text-sm">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-700 dark:text-emerald-300" aria-hidden />
          <div>
            <p className="font-semibold">Merci, votre réponse est enregistrée.</p>
            <p className="text-muted">{view.company.name ?? "L'entreprise"} a reçu vos prix. Cette demande ne peut plus être modifiée ; si besoin, contactez-la{[view.company.phone, view.company.email].filter(Boolean).length ? ` : ${[view.company.phone, view.company.email].filter(Boolean).join(' · ')}` : ''}.</p>
          </div>
        </div>
      ) : null}

      <ul className="space-y-3">
        {view.lines.map((l, idx) => {
          const p = parseSupplierPrice(prices[l.id] ?? '');
          const err = errors[l.id];
          return (
            <li key={l.id} className="rounded-2xl border border-line bg-surface p-3">
              <p className="break-words text-sm font-medium">
                <span className="text-muted">{idx + 1}. </span>
                {l.label}
              </p>
              <p className="text-xs text-muted">
                Quantité : <strong className="text-ink">{l.qty} {l.unit}</strong>
              </p>
              <div className="mt-2 flex items-center gap-2">
                <label className="sr-only" htmlFor={`p-${l.id}`}>
                  Prix unitaire de « {l.label} »
                </label>
                <Input
                  id={`p-${l.id}`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Prix unitaire"
                  value={prices[l.id] ?? ''}
                  readOnly={readOnly}
                  aria-invalid={err ? true : undefined}
                  onChange={(e) => setPrices((s) => ({ ...s, [l.id]: e.target.value }))}
                  className="min-w-0 flex-1 text-right tabular-nums"
                />
                <span className="shrink-0 text-xs text-muted">
                  {view.currency} / {l.unit}
                </span>
              </div>
              {typeof p === 'number' ? <p className="mt-1 text-right text-xs tabular-nums text-muted">Total ligne : {money(Math.round(p * l.qty * 100) / 100)}</p> : null}
              {err ? (
                <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                  {err}
                </p>
              ) : null}
              {readOnly ? (
                notes[l.id] ? <p className="mt-1 text-xs text-muted">Note : {notes[l.id]}</p> : null
              ) : openNote.has(l.id) || notes[l.id] ? (
                <Input aria-label={`Note sur « ${l.label} »`} placeholder="Marque, délai, conditionnement…" maxLength={300} value={notes[l.id] ?? ''} onChange={(e) => setNotes((s) => ({ ...s, [l.id]: e.target.value }))} className="mt-2" />
              ) : (
                <button type="button" onClick={() => setOpenNote((s) => new Set(s).add(l.id))} className="mt-1 inline-flex items-center gap-1.5 text-xs text-brand-700 underline dark:text-brand-300">
                  <MessageSquarePlus className="size-3.5" aria-hidden />
                  Ajouter une note (marque, délai…)
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between rounded-2xl bg-black/5 px-4 py-3 text-sm dark:bg-white/5">
        <span className="text-muted">
          {priced} ligne{priced > 1 ? 's' : ''} chiffrée{priced > 1 ? 's' : ''} sur {view.lines.length}
        </span>
        <span className="font-semibold tabular-nums">{money(total)}</span>
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-surface p-3">
        <Field label="Votre nom ou société" htmlFor="rf-name" error={errors.name}>
          <Input id="rf-name" value={name} maxLength={120} readOnly={readOnly} onChange={(e) => setName(e.target.value)} autoComplete="organization" />
        </Field>
        <Field label="Votre offre est valable jusqu'au (facultatif)" htmlFor="rf-valid">
          <Input id="rf-valid" type="date" value={validUntil} readOnly={readOnly} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setValidUntil(e.target.value)} />
        </Field>
        <Field label="Commentaire (facultatif)" htmlFor="rf-comment" error={errors.comment}>
          <textarea id="rf-comment" rows={3} maxLength={1000} value={comment} readOnly={readOnly} onChange={(e) => setComment(e.target.value)} placeholder="Conditions de livraison, de paiement…" className="block w-full rounded-xl border border-line bg-surface px-3 py-2 text-base sm:text-sm" />
        </Field>
      </div>

      {errors.form ? (
        <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {errors.form}
        </p>
      ) : null}
      {!sent ? (
        <div className="space-y-2">
          <Button icon={Send} type="submit" loading={sending} className="w-full">
            Envoyer mes prix
          </Button>
          <p className="text-center text-xs text-muted">Vous ne pourrez plus modifier votre réponse après l'envoi.</p>
        </div>
      ) : null}
    </form>
  );
}
