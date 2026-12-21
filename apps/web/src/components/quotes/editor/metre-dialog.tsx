'use client';

import * as React from 'react';
import { Check, Eraser, Minus, Plus, Ruler, Trash2, X } from 'lucide-react';
import { Button, Dialog, Input, cn, useToast } from '@devispro/ui';
import { METRE_MAX_ROWS, computeMetre, formatQuantity, metreSchema, metreUnit, parseMeasure, type Metre, type MetreRow } from '@devispro/core';
import type { Draft } from './types';

/** Ligne en cours de saisie : les mesures restent du TEXTE tant qu'on tape (« 3, » ne doit pas devenir « 3 »). */
interface RowDraft {
  id: string;
  label: string;
  sign: 1 | -1;
  n: string;
  l: string;
  w: string;
  h: string;
}

const FIELDS = [
  { key: 'n', short: 'Nb', aria: 'Nombre' },
  { key: 'l', short: 'Long.', aria: 'Longueur en mètres' },
  { key: 'w', short: 'Larg.', aria: 'Largeur en mètres' },
  { key: 'h', short: 'Haut.', aria: 'Hauteur en mètres' },
] as const;

const text = (v: number | null) => (v === null ? '' : String(v));
const fromMetre = (m: Metre | null): RowDraft[] => (m?.rows ?? []).map((r) => ({ id: crypto.randomUUID(), label: r.label, sign: r.sign, n: text(r.n), l: text(r.l), w: text(r.w), h: text(r.h) }));
const blank = (sign: 1 | -1): RowDraft => ({ id: crypto.randomUUID(), label: '', sign, n: '', l: '', w: '', h: '' });

/**
 * Métré d'UNE ligne : Nombre × Longueur × Largeur × Hauteur (en mètres), « + » ajoute, « − » déduit (porte, fenêtre…).
 * Appliquer écrit la quantité de la ligne ; la base ne lit que cette quantité (le métré sert à l'expliquer et à la refaire).
 */
export function MetreDialog({
  line,
  editable,
  onApply,
  onClose,
}: {
  line: Draft;
  editable: boolean;
  onApply: (metre: Metre | null, qty: number | null, unit: string | null) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [rows, setRows] = React.useState<RowDraft[]>(() => (line.metre ? fromMetre(line.metre) : [blank(1)]));

  const parsed = React.useMemo(() => {
    let invalid = 0;
    const out: MetreRow[] = rows.map((r) => {
      const v = (s: string) => {
        const m = parseMeasure(s);
        if (m === 'invalid') invalid += 1;
        return m === 'invalid' ? null : m;
      };
      return { label: r.label.trim(), sign: r.sign, n: v(r.n), l: v(r.l), w: v(r.w), h: v(r.h) };
    });
    return { rows: out, invalid };
  }, [rows]);
  const result = React.useMemo(() => computeMetre(parsed.rows), [parsed.rows]);
  const unit = metreUnit(parsed.rows);
  // L'unité suggérée ne remplace que « u » ou une unité vide : jamais celle que l'artisan a choisie
  const currentUnit = line.unit.trim();
  const nextUnit = unit && unit !== currentUnit && (currentUnit === '' || currentUnit.toLowerCase() === 'u') ? unit : null;

  const patch = (id: string, p: Partial<RowDraft>) => setRows((l) => l.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const add = (sign: 1 | -1) => setRows((l) => (l.length >= METRE_MAX_ROWS ? l : [...l, blank(sign)]));
  const full = rows.length >= METRE_MAX_ROWS;
  const bad = (s: string) => parseMeasure(s) === 'invalid';

  function apply() {
    if (parsed.invalid > 0) return toast.error('Corrigez les cases en rouge : nombres positifs, trois décimales au plus.');
    if (!result.applicable) return toast.error(result.total <= 0 ? 'La quantité doit être supérieure à zéro : vérifiez les déductions.' : 'Quantité trop grande pour une ligne de devis.');
    const m = metreSchema.safeParse({ v: 1, rows: parsed.rows });
    if (!m.success) return toast.error(m.error.issues[0]?.message ?? 'Métré invalide');
    onApply(m.data, result.total, nextUnit);
    onClose();
  }

  return (
    <Dialog open onClose={onClose} icon={Ruler} title={`Métré — ${line.label.trim() || 'ligne'}`}>
      <p className="mb-3 text-xs text-muted">
        Mesures en mètres. Remplissez seulement les cases utiles : un mur = <strong className="text-ink">Long. × Haut.</strong>, une poutre = <strong className="text-ink">Nb × Long.</strong>. Utilisez « − » pour déduire une porte ou une fenêtre.
      </p>

      <ul className="mb-3 space-y-2">
        {rows.map((r, i) => (
          <li key={r.id} className="rounded-xl border border-line p-2">
            <div className="mb-1.5 grid grid-cols-[auto_1fr_auto] items-center gap-1.5">
              <button
                type="button"
                disabled={!editable}
                aria-label={r.sign === 1 ? 'Ligne ajoutée (touchez pour déduire)' : 'Ligne déduite (touchez pour ajouter)'}
                onClick={() => patch(r.id, { sign: r.sign === 1 ? -1 : 1 })}
                className={cn('grid size-9 place-items-center rounded-lg border text-sm font-semibold', r.sign === 1 ? 'border-line' : 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400')}
              >
                {r.sign === 1 ? <Plus className="size-4" aria-hidden /> : <Minus className="size-4" aria-hidden />}
              </button>
              <Input aria-label="Désignation de la mesure" placeholder={r.sign === 1 ? 'Ex. Mur façade nord' : 'Ex. Porte, fenêtre'} value={r.label} disabled={!editable} maxLength={120} onChange={(e) => patch(r.id, { label: e.target.value })} />
              {editable ? (
                <button type="button" aria-label="Retirer cette mesure" onClick={() => setRows((l) => l.filter((x) => x.id !== r.id))} className="grid size-9 place-items-center rounded-lg text-red-500 hover:bg-red-500/10">
                  <Trash2 className="size-4" aria-hidden />
                </button>
              ) : (
                <span />
              )}
            </div>
            <div className="grid grid-cols-4 items-end gap-1.5">
              {FIELDS.map((f) => (
                <label key={f.key} className="block">
                  <span className="block text-[10px] leading-4 text-muted">{f.short}</span>
                  <Input aria-label={f.aria} aria-invalid={bad(r[f.key])} className={cn('!h-9 !px-2', bad(r[f.key]) && 'border-red-500')} inputMode="decimal" value={r[f.key]} disabled={!editable} onChange={(e) => patch(r.id, { [f.key]: e.target.value })} />
                </label>
              ))}
            </div>
            <p className={cn('mt-1 text-right text-xs tabular-nums', r.sign === -1 ? 'text-red-600 dark:text-red-400' : 'text-muted')} aria-label={`Quantité de la mesure ${i + 1}`}>
              = {formatQuantity(result.rows[i] ?? 0)}
            </p>
          </li>
        ))}
      </ul>

      {editable ? (
        <div className="mb-4 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={Plus} disabled={full} onClick={() => add(1)}>
            Ajouter une mesure
          </Button>
          <Button variant="secondary" size="sm" icon={Minus} disabled={full} onClick={() => add(-1)}>
            Ajouter une déduction
          </Button>
        </div>
      ) : null}

      <dl className="mb-4 space-y-1.5 rounded-xl bg-black/5 p-3 text-sm dark:bg-white/5">
        <div className="flex justify-between text-muted">
          <dt>Total des mesures</dt>
          <dd className="tabular-nums">{formatQuantity(result.added)}</dd>
        </div>
        {result.deducted > 0 ? (
          <div className="flex justify-between text-muted">
            <dt>Déductions</dt>
            <dd className="tabular-nums">− {formatQuantity(result.deducted)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
          <dt>Quantité de la ligne</dt>
          <dd className="tabular-nums">
            {formatQuantity(result.total)} {nextUnit ?? (currentUnit || unit || '')}
          </dd>
        </div>
        {nextUnit ? <p className="text-right text-xs text-muted">L'unité de la ligne passera de « {currentUnit || '—'} » à « {nextUnit} ».</p> : null}
        {unit === null && rows.some((r) => r.l || r.w || r.h || r.n) && currentUnit !== '' ? (
          <p className="text-right text-xs text-muted">Les mesures mélangent plusieurs types (longueurs, surfaces…) : vérifiez l'unité.</p>
        ) : null}
      </dl>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" icon={X} onClick={onClose}>
          {editable ? 'Annuler' : 'Fermer'}
        </Button>
        {editable && line.metre ? (
          <Button
            icon={Eraser}
            variant="ghost"
            onClick={() => {
              onApply(null, null, null);
              onClose();
            }}
          >
            Retirer le métré
          </Button>
        ) : null}
        {editable ? (
          <Button icon={Check} onClick={apply} disabled={parsed.invalid > 0 || !result.applicable}>
            Appliquer la quantité
          </Button>
        ) : null}
      </div>
    </Dialog>
  );
}
