import { BookmarkCheck, BookmarkPlus, Calculator, ChevronDown, ChevronUp, Copy, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Input, SuggestInput, cn, type Suggestion } from '@devispro/ui';
import { computeTotals, formatMoney, moveWithinGroup, partitionBySection } from '@devispro/core';
import type { Draft, SectionDraft } from './types';
import { LotHeading, LotSelect } from './lot-select';
import { num } from './types';
import { IconButton } from './icon-button';

// Colonnes (désignation, qté, unité, prix, total, actions) — classes écrites en entier pour que Tailwind les détecte
const ROW_GRID = 'sm:grid-cols-[1fr_4.5rem_4.5rem_7rem_7.5rem_10.5rem]';

export interface LinesCardProps {
  items: Draft[];
  sections: readonly SectionDraft[];
  currency: string;
  canWrite: boolean;
  editable: boolean;
  /** Articles de la bibliothèque (pour la saisie assistée) : `null` = pas de liste (lecture seule). */
  /** Suggestions de la bibliothèque pour la désignation (null = aucune). */
  catalogSuggestions: readonly Suggestion[] | null;
  inLibrary: (d: Draft) => boolean;
  notInLibraryCount: number;
  onLabelChange: (d: Draft, value: string) => void;
  onEdit: (id: string, patch: Partial<Draft>) => void;
  onBlur: () => void;
  /** Ajoute une ligne ; `sectionId` : lot visé (null = sans lot), absent = même lot que la dernière ligne. */
  onAdd: (sectionId?: string | null) => void;
  onSection: (id: string, sectionId: string | null) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onDuplicate: (id: string) => void;
  onSaveToLibrary: (d: Draft) => void;
  onSaveAllToLibrary: () => void;
  onOpenDetail: (id: string) => void;
}

/** Tableau des lignes du devis : présentationnel, toute la logique est dans l'éditeur. */
export function LinesCard(p: LinesCardProps) {
  const parts = partitionBySection(p.sections, p.items);
  const grouped = p.sections.length > 0;
  return (
    <Card className="mb-4 p-0 sm:p-0">
      <div className="hidden grid-cols-[1fr_4.5rem_4.5rem_7rem_7.5rem_10.5rem] gap-2 border-b border-line px-4 py-2.5 text-xs font-medium text-muted sm:grid">
        <span>Désignation</span>
        <span>Qté</span>
        <span>Unité</span>
        <span>Prix unitaire</span>
        <span className="text-right">Total</span>
        <span />
      </div>
      {p.items.length === 0 && p.sections.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">Aucune ligne. Ajoutez votre première prestation ou fourniture.</p>
      ) : (
        <div>
          {parts.map((part) => (
            <div key={part.section?.id ?? 'none'}>
              {grouped ? <LotHeading title={part.section ? part.section.title : null} count={part.items.length} onAdd={p.editable ? () => p.onAdd(part.section?.id ?? null) : undefined} /> : null}
              {part.items.length === 0 ? <p className="px-4 py-3 text-xs text-muted">Aucune ligne dans ce lot.</p> : null}
        <ul className="divide-y divide-line">
          {part.items.map((d) => {
            const invalid = d.label.trim() === '';
            const lineTotal = computeTotals([{ qty: num(d.qty), unit_price: num(d.unit_price), client_supplied: d.client_supplied }], 0, 0).subtotal;
            return (
              <li key={d.id} className={cn('grid grid-cols-3 gap-2 p-4 sm:items-center sm:py-2.5', ROW_GRID)}>
                {p.editable ? (
                  <SuggestInput
                    id={`label-${d.id}`}
                    aria-label="Désignation"
                    wrapperClassName="col-span-3 sm:col-span-1"
                    className={cn(invalid && 'border-red-500')}
                    value={d.label}
                    suggestions={p.catalogSuggestions ?? []}
                    onValueChange={(v) => p.onLabelChange(d, v)}
                    onBlur={p.onBlur}
                  />
                ) : (
                  // Verrouillé : on lit la désignation en entier (une saisie désactivée la coupe sur téléphone)
                  <p className="col-span-3 break-words text-sm font-medium sm:col-span-1">{d.label}</p>
                )}
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-muted sm:hidden">Qté</span>
                  <Input aria-label="Quantité" inputMode="decimal" value={d.qty} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { qty: e.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-muted sm:hidden">Unité</span>
                  <Input aria-label="Unité" value={d.unit} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { unit: e.target.value })} />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-muted sm:hidden">Prix unitaire</span>
                  <Input aria-label="Prix unitaire" inputMode="decimal" value={d.unit_price} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, d.breakdown ? { unit_price: e.target.value, breakdown: null } : { unit_price: e.target.value })} />
                </label>
                {d.client_supplied ? (
                  <p className="col-span-3 text-right text-sm font-medium text-muted sm:col-span-1">Fourni par le client</p>
                ) : (
                  <p className="col-span-3 text-right text-sm font-semibold tabular-nums sm:col-span-1">{formatMoney(lineTotal, p.currency)}</p>
                )}
                <div className="col-span-3 flex justify-end gap-0.5 sm:col-span-1">
                  {p.editable || d.breakdown ? (
                    <IconButton label={d.breakdown ? `Voir le détail du prix de ${d.label}` : `Détailler le prix de ${d.label}`} onClick={() => p.onOpenDetail(d.id)}>
                      <Calculator className={cn('size-4', d.breakdown && 'text-brand-600')} />
                    </IconButton>
                  ) : null}
                  {p.canWrite ? (
                    p.inLibrary(d) ? (
                      <span className="grid size-10 place-items-center text-emerald-600 sm:size-8" title="Déjà dans la bibliothèque">
                        <BookmarkCheck className="size-4" aria-label="Déjà dans la bibliothèque" />
                      </span>
                    ) : (
                      <IconButton label={`Enregistrer « ${d.label} » dans la bibliothèque`} onClick={() => p.onSaveToLibrary(d)} disabled={!d.label.trim()}>
                        <BookmarkPlus className="size-4" />
                      </IconButton>
                    )
                  ) : null}
                  {p.editable ? (
                    <>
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
                    </>
                  ) : null}
                </div>
                {p.editable || d.client_supplied ? (
                  <label className="col-span-3 flex items-center gap-2 text-xs text-muted sm:col-span-6">
                    <input
                      type="checkbox"
                      className="size-4 accent-brand-600"
                      checked={d.client_supplied}
                      disabled={!p.editable}
                      onChange={(e) => {
                        p.onEdit(d.id, { client_supplied: e.target.checked });
                        p.onBlur();
                      }}
                    />
                    <span>
                      Fourni par le client <span className="hidden sm:inline">(la ligne reste au devis mais n’entre pas dans le total à payer)</span>
                    </span>
                  </label>
                ) : null}
                <LotSelect sections={p.sections} value={d.section_id} disabled={!p.editable} onChange={(v) => p.onSection(d.id, v)} />
              </li>
            );
          })}
        </ul>
            </div>
          ))}
        </div>
      )}
      {p.canWrite ? (
        <div className="flex flex-wrap gap-2 border-t border-line p-3">
          {p.editable ? (
            <Button variant="secondary" size="sm" onClick={() => p.onAdd()}>
              <Plus className="size-4" aria-hidden /> Ajouter une ligne
            </Button>
          ) : null}
          {p.notInLibraryCount > 0 ? (
            <Button variant="ghost" size="sm" onClick={p.onSaveAllToLibrary}>
              <BookmarkPlus className="size-4" aria-hidden /> Enregistrer {p.notInLibraryCount} ligne{p.notInLibraryCount > 1 ? 's' : ''} en bibliothèque
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
