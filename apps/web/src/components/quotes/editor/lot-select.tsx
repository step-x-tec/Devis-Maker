import { Plus } from 'lucide-react';
import { Select } from '@devispro/ui';
import type { SectionDraft } from './types';

/** Choix du lot d'une ligne. N'apparaît que si le devis a au moins un lot. */
export function LotSelect({
  sections,
  value,
  disabled,
  onChange,
  className,
}: {
  sections: readonly SectionDraft[];
  value: string | null;
  disabled: boolean;
  onChange: (sectionId: string | null) => void;
  className?: string;
}) {
  if (sections.length === 0) return null;
  const known = value !== null && sections.some((s) => s.id === value);
  return (
    <label className={className ?? 'col-span-3 flex items-center gap-2 sm:col-span-6'}>
      <span className="shrink-0 text-[11px] text-muted">Lot</span>
      <Select aria-label="Lot de la ligne" className="max-w-sm" value={known ? value! : ''} disabled={disabled} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Sans lot</option>
        {sections.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title.trim() || 'Lot sans titre'}
          </option>
        ))}
      </Select>
    </label>
  );
}

/** En-tête d'un bloc de lignes dans un tableau : titre du lot (ou « Sans lot »), avec « + Ligne » pour y ajouter directement. */
export function LotHeading({ title, count, onAdd }: { title: string | null; count: number; onAdd?: () => void }) {
  const name = title === null ? 'Sans lot' : title.trim() || 'Lot sans titre';
  return (
    <div className="flex items-center justify-between gap-2 border-t border-line bg-black/[0.03] px-4 py-1.5 text-xs first:border-t-0 dark:bg-white/[0.04]">
      <span className="min-w-0 truncate font-semibold uppercase tracking-wide text-muted">{name}</span>
      <span className="flex shrink-0 items-center gap-2 text-muted">
        {count} ligne{count > 1 ? 's' : ''}
        {onAdd ? (
          <button type="button" onClick={onAdd} className="inline-flex h-7 items-center gap-1 rounded-md px-2 font-medium text-brand-700 hover:bg-black/5 dark:text-brand-500 dark:hover:bg-white/10" aria-label={`Ajouter une ligne dans ${name}`}>
            <Plus className="size-3.5" aria-hidden /> Ligne
          </button>
        ) : null}
      </span>
    </div>
  );
}
