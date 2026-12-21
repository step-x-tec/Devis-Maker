import { BookmarkCheck, BookmarkPlus, Calculator, ChevronDown, ChevronUp, Copy, HandCoins, MoreHorizontal, Plus, Ruler, Trash2 } from 'lucide-react';
import { Button, Card, Input, Menu, SuggestInput, cn, type MenuEntry, type Suggestion } from '@devispro/ui';
import { computeTotals, formatMoney, moveWithinGroup, partitionBySection } from '@devispro/core';
import type { Draft, SectionDraft } from './types';
import { LotHeading } from './lot-select';
import { num } from './types';
import { IconButton } from './icon-button';

// Colonnes (désignation, qté, unité, prix, total, actions) — classes écrites en entier pour que Tailwind les détecte
const ROW_GRID = 'sm:grid-cols-[1fr_4rem_4rem_6.5rem_7.5rem_4.75rem]';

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
  onOpenMetre: (id: string) => void;
}

/** Actions secondaires d'une ligne : rangées dans le menu « ⋯ » pour que chaque ligne ne tienne que sur une ligne d'écran. */
function lineMenu(p: LinesCardProps, d: Draft): MenuEntry[] {
  const name = d.label.trim() || 'cette ligne';
  const out: MenuEntry[] = [];
  if (p.canWrite) {
    out.push(
      p.inLibrary(d)
        ? { label: 'Déjà dans vos articles', icon: <BookmarkCheck />, onSelect: () => {}, disabled: true }
        : { label: 'Enregistrer dans mes articles', icon: <BookmarkPlus />, onSelect: () => p.onSaveToLibrary(d), disabled: !d.label.trim() },
    );
  }
  // Le métré explique la quantité : pas pour une main d'œuvre en % (sa quantité ne compte pas)
  if ((p.editable || d.metre) && d.pct === null) {
    out.push({ label: d.metre ? 'Voir le métré' : 'Métré (calculer la quantité)', hint: d.metre ? 'enregistré' : undefined, icon: <Ruler />, onSelect: () => p.onOpenMetre(d.id) });
  }
  if (p.editable) {
    out.push({
      label: 'Fourni par le client',
      hint: 'hors total',
      icon: <HandCoins />,
      checked: d.client_supplied,
      onSelect: () => {
        p.onEdit(d.id, { client_supplied: !d.client_supplied });
        p.onBlur();
      },
    });
    if (p.sections.length > 0) {
      out.push({ type: 'separator' }, { type: 'heading', label: 'Ranger dans le lot' });
      out.push({ label: 'Sans lot', checked: d.section_id === null, onSelect: () => p.onSection(d.id, null) });
      for (const s of p.sections) out.push({ label: s.title.trim() || 'Lot sans titre', checked: d.section_id === s.id, onSelect: () => p.onSection(d.id, s.id) });
    }
    out.push(
      { type: 'separator' },
      { label: 'Monter', icon: <ChevronUp />, onSelect: () => p.onMove(d.id, -1), disabled: !moveWithinGroup(p.items, d.id, -1) },
      { label: 'Descendre', icon: <ChevronDown />, onSelect: () => p.onMove(d.id, 1), disabled: !moveWithinGroup(p.items, d.id, 1) },
      { label: 'Dupliquer la ligne', icon: <Copy />, onSelect: () => p.onDuplicate(d.id) },
      { type: 'separator' },
      { label: `Supprimer ${name}`, icon: <Trash2 />, onSelect: () => p.onRemove(d.id), danger: true },
    );
  }
  return out;
}

/** Tableau des lignes du devis : présentationnel, toute la logique est dans l'éditeur. */
export function LinesCard(p: LinesCardProps) {
  const parts = partitionBySection(p.sections, p.items);
  const grouped = p.sections.length > 0;
  return (
    <Card className="mb-4 p-0 sm:p-0">
      <div className="hidden grid-cols-[1fr_4rem_4rem_6.5rem_7.5rem_4.75rem] gap-2 border-b border-line px-3 py-2 text-xs font-medium text-muted sm:grid">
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
            const lineTotal = computeTotals([{ qty: num(d.qty), unit_price: num(d.unit_price), client_supplied: d.client_supplied }], 0, 0).subtotal;
            // Rouge seulement si la ligne a un prix mais pas de désignation : une ligne tout juste ajoutée n'est pas une erreur
            const invalid = d.label.trim() === '' && num(d.qty) * num(d.unit_price) !== 0;
            return (
              <li key={d.id} className={cn('grid grid-cols-[1fr_auto] items-start gap-x-2 gap-y-1 px-3 py-2 sm:items-center', ROW_GRID)}>
                {p.editable ? (
                  <SuggestInput
                    id={`label-${d.id}`}
                    aria-label="Désignation"
                    placeholder="Désignation (tapez pour chercher dans vos articles)"
                    className={cn('!h-10 sm:!h-9', invalid && 'border-red-500')}
                    value={d.label}
                    suggestions={p.catalogSuggestions ?? []}
                    onValueChange={(v) => p.onLabelChange(d, v)}
                    onBlur={p.onBlur}
                  />
                ) : (
                  // Verrouillé : on lit la désignation en entier (une saisie désactivée la coupe sur téléphone)
                  <p className="break-words py-1 text-sm font-medium">{d.label}</p>
                )}
                <div className="col-span-2 grid grid-cols-[3.25rem_3.25rem_minmax(0,1fr)_auto] items-end gap-1.5 sm:contents">
                  <label className="block">
                    <span className="block text-[10px] leading-4 text-muted sm:hidden">Qté</span>
                    <Input className="!h-9 !px-2" aria-label="Quantité" inputMode="decimal" value={d.qty} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, d.metre ? { qty: e.target.value, metre: null } : { qty: e.target.value })} />
                  </label>
                  <label className="block">
                    <span className="block text-[10px] leading-4 text-muted sm:hidden">Unité</span>
                    <Input className="!h-9 !px-2" aria-label="Unité" value={d.unit} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, { unit: e.target.value })} />
                  </label>
                  <label className="block">
                    <span className="block text-[10px] leading-4 text-muted sm:hidden">Prix</span>
                    <Input className="!h-9 !px-2" aria-label="Prix unitaire" inputMode="decimal" value={d.unit_price} disabled={!p.editable} onChange={(e) => p.onEdit(d.id, d.breakdown ? { unit_price: e.target.value, breakdown: null } : { unit_price: e.target.value })} />
                  </label>
                  {d.client_supplied ? (
                    <p className="pb-2 text-right text-xs font-medium leading-tight text-muted sm:min-w-24 sm:pb-0 sm:text-sm">Fourni client</p>
                  ) : (
                    <p className="pb-2 text-right text-[13px] font-semibold tabular-nums sm:min-w-24 sm:pb-0 sm:text-sm">{formatMoney(lineTotal, p.currency)}</p>
                  )}
                </div>
                <div className="col-start-2 row-start-1 flex items-center justify-end sm:order-last sm:col-start-auto sm:row-start-auto">
                  {p.editable || d.breakdown ? (
                    <IconButton label={d.breakdown ? `Voir le détail du prix de ${d.label}` : `Détailler le prix de ${d.label}`} onClick={() => p.onOpenDetail(d.id)}>
                      <Calculator className={cn('size-4', d.breakdown && 'text-brand-600')} />
                    </IconButton>
                  ) : null}
                  <Menu
                    label={`Autres actions pour la ligne ${d.label || ''}`.trim()}
                    className="grid size-10 place-items-center rounded-lg text-muted transition-colors hover:bg-black/5 hover:text-ink sm:size-8 dark:hover:bg-white/10"
                    entries={lineMenu(p, d)}
                  >
                    <MoreHorizontal className="size-4" aria-hidden />
                  </Menu>
                </div>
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
