import { Banknote, ChevronDown, ChevronUp, Copy, HardHat, MoreHorizontal, Percent, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Input, Menu, Select, cn, type MenuEntry } from '@devispro/ui';
import { formatMoney, moveWithinGroup, partitionBySection } from '@devispro/core';
import type { LaborRateRow } from '@/lib/queries';
import type { Draft, SectionDraft } from './types';
import { LotHeading } from './lot-select';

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
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2">
                <Input
                  id={`label-${d.id}`}
                  aria-label="Désignation de la main d'œuvre"
                  placeholder="Désignation (ex. Maçon, Électricien)"
                  className={cn('!h-10 min-w-0 flex-1 basis-48 sm:!h-9', d.label.trim() === '' && d.label !== '' && 'border-red-500')}
                  value={d.label}
                  autoComplete="off"
                  disabled={!p.editable}
                  onChange={(e) => p.onEdit(d.id, { label: e.target.value })}
                  onBlur={p.onBlur}
                />
                <div role="group" aria-label="Mode de calcul" className="inline-flex shrink-0 overflow-hidden rounded-lg border border-line text-xs">
                  <button
                    type="button"
                    aria-pressed={!percent}
                    disabled={!p.editable}
                    onClick={() => p.onMode(d.id, 'fixed')}
                    className={cn('inline-flex h-9 items-center gap-1 px-2.5 font-medium', !percent ? 'bg-brand-600 text-white' : 'text-muted hover:bg-black/5 dark:hover:bg-white/10')}
                  >
                    <Banknote className="size-3" aria-hidden /> Montant
                  </button>
                  <button
                    type="button"
                    aria-pressed={percent}
                    disabled={!p.editable}
                    onClick={() => p.onMode(d.id, 'percent')}
                    className={cn('inline-flex h-9 items-center gap-1 border-l border-line px-2.5 font-medium', percent ? 'bg-brand-600 text-white' : 'text-muted hover:bg-black/5 dark:hover:bg-white/10')}
                  >
                    <Percent className="size-3" aria-hidden /> Articles
                  </button>
                </div>

                {percent ? (
                  <label className="inline-flex items-center gap-1.5 text-sm">
                    <Input aria-label="Pourcentage des articles" className="!h-9 !w-16 !px-2" inputMode="decimal" value={d.pct ?? ''} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { pct: e.target.value })} />
                    <span className="text-muted">% de {formatMoney(p.articlesTotal, p.currency)}</span>
                  </label>
                ) : (
                  <div className="flex items-center gap-1.5 text-sm">
                    <Input aria-label="Quantité" className="!h-9 !w-16 !px-2" inputMode="decimal" value={d.qty} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { qty: e.target.value })} />
                    <Input aria-label="Unité" className="!h-9 !w-16 !px-2" value={d.unit} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { unit: e.target.value })} />
                    <span className="text-muted">×</span>
                    <Input aria-label="Prix unitaire" className="!h-9 !w-24 !px-2" inputMode="decimal" value={d.unit_price} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { unit_price: e.target.value })} />
                  </div>
                )}

                <p className="ml-auto w-28 shrink-0 text-right text-sm font-semibold tabular-nums">{formatMoney(p.amounts.get(d.id) ?? 0, p.currency)}</p>
                {p.editable ? (
                  <Menu
                    label={`Autres actions pour la ligne ${d.label || ''}`.trim()}
                    className="grid size-10 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-black/5 hover:text-ink sm:size-8 dark:hover:bg-white/10"
                    entries={[
                      ...(p.sections.length > 0
                        ? ([
                            { type: 'heading', label: 'Ranger dans le lot' },
                            { label: 'Sans lot', checked: d.section_id === null, onSelect: () => p.onSection(d.id, null) },
                            ...p.sections.map((s) => ({ label: s.title.trim() || 'Lot sans titre', checked: d.section_id === s.id, onSelect: () => p.onSection(d.id, s.id) })),
                            { type: 'separator' },
                          ] as MenuEntry[])
                        : []),
                      { label: 'Monter', icon: <ChevronUp />, onSelect: () => p.onMove(d.id, -1), disabled: !moveWithinGroup(p.items, d.id, -1) },
                      { label: 'Descendre', icon: <ChevronDown />, onSelect: () => p.onMove(d.id, 1), disabled: !moveWithinGroup(p.items, d.id, 1) },
                      { label: 'Dupliquer la ligne', icon: <Copy />, onSelect: () => p.onDuplicate(d.id) },
                      { type: 'separator' },
                      { label: 'Supprimer la ligne', icon: <Trash2 />, onSelect: () => p.onRemove(d.id), danger: true },
                    ]}
                  >
                    <MoreHorizontal className="size-4" aria-hidden />
                  </Menu>
                ) : null}
                {percent && p.articlesTotal === 0 ? <p className="basis-full text-xs text-amber-700 dark:text-amber-400">Aucun article pour l'instant : ce pourcentage vaut 0 tant que le total des articles est nul.</p> : null}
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
