import { ChevronDown, ChevronUp, Copy, HardHat, Percent, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Input, Select, cn } from '@devispro/ui';
import { formatMoney, moveWithinGroup, partitionBySection } from '@devispro/core';
import type { LaborRateRow } from '@/lib/queries';
import type { Draft, SectionDraft } from './types';
import { LotHeading, LotSelect } from './lot-select';
import { IconButton } from './icon-button';

export interface LaborCardProps {
  /** Lignes de main d'œuvre, dans l'ordre. */
  items: Draft[];
  sections: readonly SectionDraft[];
  /** Total des articles (avant remise) : base du pourcentage. */
  articlesTotal: number;
  /** Montant de chaque ligne, calculé comme par la base (un % porte sur les articles). */
  amounts: ReadonlyMap<string, number>;
  currency: string;
  editable: boolean;
  canWrite: boolean;
  rates: readonly LaborRateRow[];
  onEdit: (id: string, patch: Partial<Draft>) => void;
  onBlur: () => void;
  onAdd: (mode: 'fixed' | 'percent', rate?: { trade: string; unit: string; rate: number }) => void;
  onSection: (id: string, sectionId: string | null) => void;
  onMode: (id: string, mode: 'fixed' | 'percent') => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onDuplicate: (id: string) => void;
}

const unitOf = (u: string) => (u === 'j' ? 'jour' : u);

/**
 * Main d'œuvre, isolée des articles : chaque ligne est à MONTANT FIXE (quantité × prix, ex. 3 jours × 25 000)
 * ou en POURCENTAGE du total des articles avant remise (ex. 30 %). Présentationnel : la logique est dans l'éditeur.
 */
export function LaborCard(p: LaborCardProps) {
  if (p.items.length === 0 && !p.editable) return null; // devis verrouillé sans main d'œuvre : rien à montrer
  const parts = partitionBySection(p.sections, p.items).filter((x) => x.items.length > 0);
  const grouped = p.sections.length > 0;
  return (
    <Card className="mb-4 p-0 sm:p-0">
      <div className="flex items-start gap-2 border-b border-line px-4 py-3">
        <HardHat className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
        <div>
          <h2 className="text-sm font-semibold">Main d'œuvre</h2>
          <p className="text-xs text-muted">Séparée des articles : un montant fixe, ou un pourcentage du total des articles (avant remise).</p>
        </div>
      </div>

      {p.items.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted">Aucune ligne de main d'œuvre.</p>
      ) : (
        <div>
          {parts.map((part) => (
            <div key={part.section?.id ?? 'none'}>
              {grouped ? <LotHeading title={part.section ? part.section.title : null} count={part.items.length} /> : null}
        <ul className="divide-y divide-line">
          {part.items.map((d) => {
            const percent = d.pct !== null;
            const invalid = d.label.trim() === '';
            return (
              <li key={d.id} className="space-y-2 p-4 sm:py-3">
                <div className="flex items-center gap-2">
                  <Input
                    id={`label-${d.id}`}
                    aria-label="Désignation de la main d'œuvre"
                    className={cn('min-w-0 flex-1', invalid && 'border-red-500')}
                    value={d.label}
                    autoComplete="off"
                    disabled={!p.editable}
                    onChange={(e) => p.onEdit(d.id, { label: e.target.value })}
                    onBlur={p.onBlur}
                  />
                  <p className="w-28 shrink-0 text-right text-sm font-semibold tabular-nums sm:w-32">{formatMoney(p.amounts.get(d.id) ?? 0, p.currency)}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div role="group" aria-label="Mode de calcul" className="inline-flex overflow-hidden rounded-lg border border-line text-xs">
                    <button
                      type="button"
                      aria-pressed={!percent}
                      disabled={!p.editable}
                      onClick={() => p.onMode(d.id, 'fixed')}
                      className={cn('h-9 px-3 font-medium sm:h-8', !percent ? 'bg-brand-600 text-white' : 'text-muted hover:bg-black/5 dark:hover:bg-white/10')}
                    >
                      Montant fixe
                    </button>
                    <button
                      type="button"
                      aria-pressed={percent}
                      disabled={!p.editable}
                      onClick={() => p.onMode(d.id, 'percent')}
                      className={cn('inline-flex h-9 items-center gap-1 border-l border-line px-3 font-medium sm:h-8', percent ? 'bg-brand-600 text-white' : 'text-muted hover:bg-black/5 dark:hover:bg-white/10')}
                    >
                      <Percent className="size-3" aria-hidden /> % des articles
                    </button>
                  </div>

                  {percent ? (
                    <label className="inline-flex items-center gap-2 text-sm">
                      <Input
                        aria-label="Pourcentage des articles"
                        className="w-24"
                        inputMode="decimal"
                        value={d.pct ?? ''}
                        disabled={!p.editable}
                        onChange={(e) => p.onEdit(d.id, { pct: e.target.value })}
                      />
                      <span className="text-muted">% de {formatMoney(p.articlesTotal, p.currency)}</span>
                    </label>
                  ) : (
                    <div className="flex items-center gap-2 text-sm">
                      <Input aria-label="Quantité" className="w-20" inputMode="decimal" value={d.qty} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { qty: e.target.value })} />
                      <Input aria-label="Unité" className="w-20" value={d.unit} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { unit: e.target.value })} />
                      <span className="text-muted">×</span>
                      <Input aria-label="Prix unitaire" className="w-28" inputMode="decimal" value={d.unit_price} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { unit_price: e.target.value })} />
                    </div>
                  )}

                  {p.editable ? (
                    <div className="ml-auto flex gap-0.5">
                      <IconButton label="Monter la ligne" onClick={() => p.onMove(d.id, -1)} disabled={!moveWithinGroup(p.items, d.id, -1)}>
                        <ChevronUp className="size-4" />
                      </IconButton>
                      <IconButton label="Descendre la ligne" onClick={() => p.onMove(d.id, 1)} disabled={!moveWithinGroup(p.items, d.id, 1)}>
                        <ChevronDown className="size-4" />
                      </IconButton>
                      <IconButton label="Dupliquer la ligne" onClick={() => p.onDuplicate(d.id)}>
                        <Copy className="size-4" />
                      </IconButton>
                      <IconButton label={`Supprimer la ligne ${d.label}`} onClick={() => p.onRemove(d.id)} danger>
                        <Trash2 className="size-4" />
                      </IconButton>
                    </div>
                  ) : null}
                </div>
                <LotSelect sections={p.sections} value={d.section_id} disabled={!p.editable} onChange={(v) => p.onSection(d.id, v)} className="flex items-center gap-2" />
                {percent && p.articlesTotal === 0 ? <p className="text-xs text-amber-700 dark:text-amber-400">Aucun article pour l'instant : ce pourcentage vaut 0 tant que le total des articles est nul.</p> : null}
              </li>
            );
          })}
        </ul>
            </div>
          ))}
        </div>
      )}

      {p.canWrite && p.editable ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-line p-3">
          <Button variant="secondary" size="sm" onClick={() => p.onAdd('fixed')}>
            <Plus className="size-4" aria-hidden /> Montant fixe
          </Button>
          <Button variant="secondary" size="sm" onClick={() => p.onAdd('percent')}>
            <Percent className="size-4" aria-hidden /> % des articles
          </Button>
          {p.rates.length > 0 ? (
            <Select
              aria-label="Ajouter depuis mes tarifs de main d'œuvre"
              className="w-auto max-w-[14rem] text-sm"
              value=""
              onChange={(e) => {
                const r = p.rates.find((x) => x.id === e.target.value);
                if (r) p.onAdd('fixed', { trade: r.trade, unit: unitOf(r.unit), rate: Number(r.rate) });
              }}
            >
              <option value="">Depuis mes tarifs…</option>
              {p.rates.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.trade} — {formatMoney(Number(r.rate), p.currency)} / {unitOf(r.unit)}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
