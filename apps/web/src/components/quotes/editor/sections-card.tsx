import { ChevronDown, ChevronUp, Layers, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Input, Select, cn } from '@devispro/ui';
import { MAX_SECTIONS_PER_QUOTE, NUMBERING_STYLES, formatMoney, type LotGroup, type NumberingStyle } from '@devispro/core';
import type { SectionDraft } from './types';
import { IconButton } from './icon-button';

export interface SectionsCardProps {
  sections: readonly SectionDraft[];
  /** Un groupe par lot (dans l'ordre) : numéro et sous-total calculés comme à l'impression. */
  groups: readonly LotGroup<SectionDraft, unknown>[];
  numbering: NumberingStyle;
  currency: string;
  /** Lignes et lots modifiables (devis non verrouillé, droit d'écriture). */
  editable: boolean;
  /** Le style de numérotation reste modifiable sur un devis accepté (il ne change aucun montant). */
  canWrite: boolean;
  onAdd: () => void;
  onRename: (id: string, title: string) => void;
  onBlur: () => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
  onNumbering: (style: NumberingStyle) => void;
}

/** Lots du devis (Terrassements, Fondations…) : titres, ordre, sous-totaux et style de numérotation. Présentationnel. */
export function SectionsCard(p: SectionsCardProps) {
  if (p.sections.length === 0 && !p.editable) return null;
  const subtotalOf = new Map(p.groups.filter((g) => g.section).map((g) => [g.section!.id, g]));

  return (
    <Card className="mb-4 p-0 sm:p-0">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex items-start gap-2">
          <Layers className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
          <div>
            <h2 className="text-sm font-semibold">Lots</h2>
            <p className="text-xs text-muted">Regroupez les lignes par lot (Terrassements, Fondations…) : chaque lot a son sous-total sur le devis imprimé.</p>
          </div>
        </div>
        {p.sections.length > 0 ? (
          <label className="flex items-center gap-2 text-xs text-muted">
            Numérotation
            <Select aria-label="Style de numérotation" value={p.numbering} disabled={!p.canWrite} onChange={(e) => p.onNumbering(e.target.value as NumberingStyle)} className="w-44">
              {NUMBERING_STYLES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
      </div>

      {p.sections.length > 0 ? (
        <ul className="divide-y divide-line">
          {p.sections.map((s, idx) => {
            const g = subtotalOf.get(s.id);
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                {g?.code ? <span className="w-9 shrink-0 font-mono text-xs text-muted">{g.code}</span> : null}
                <Input
                  id={`section-${s.id}`}
                  aria-label="Titre du lot"
                  className={cn('min-w-0 flex-1 basis-48', s.title.trim() === '' && 'border-red-500')}
                  value={s.title}
                  maxLength={160}
                  autoComplete="off"
                  disabled={!p.editable}
                  onChange={(e) => p.onRename(s.id, e.target.value)}
                  onBlur={p.onBlur}
                />
                <span className="w-28 shrink-0 text-right text-sm tabular-nums sm:w-36" title={`Sous-total du lot (${g?.lines.length ?? 0} ligne${(g?.lines.length ?? 0) > 1 ? 's' : ''}, avant remise)`}>
                  <span className="font-semibold">{formatMoney(g?.subtotal ?? 0, p.currency)}</span>
                </span>
                {p.editable ? (
                  <span className="flex gap-0.5">
                    <IconButton label={`Monter le lot ${s.title}`} onClick={() => p.onMove(s.id, -1)} disabled={idx === 0}>
                      <ChevronUp className="size-4" />
                    </IconButton>
                    <IconButton label={`Descendre le lot ${s.title}`} onClick={() => p.onMove(s.id, 1)} disabled={idx === p.sections.length - 1}>
                      <ChevronDown className="size-4" />
                    </IconButton>
                    <IconButton label={`Supprimer le lot ${s.title}`} onClick={() => p.onRemove(s.id)} danger>
                      <Trash2 className="size-4" />
                    </IconButton>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-4 py-4 text-sm text-muted">Aucun lot : les lignes sont imprimées à la suite. Les devis de chantier gagnent à être découpés en lots.</p>
      )}

      {p.editable ? (
        <div className="border-t border-line p-3">
          <Button variant="secondary" size="sm" onClick={p.onAdd} disabled={p.sections.length >= MAX_SECTIONS_PER_QUOTE}>
            <Plus className="size-4" aria-hidden /> Ajouter un lot
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
