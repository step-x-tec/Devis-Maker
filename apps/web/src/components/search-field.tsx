'use client';

import { Search, X } from 'lucide-react';
import { Input } from '@devispro/ui';

/** Champ de recherche commun aux listes : loupe, bouton « effacer », police 16 px (pas de zoom sur iPhone). */
export function SearchField({ value, onChange, placeholder, label, className }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; className?: string }) {
  return (
    <div className={`relative ${className ?? ''}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <Input type="text" inputMode="search" enterKeyHint="search" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} className="pl-9 pr-10" />
      {value ? (
        <button type="button" onClick={() => onChange('')} aria-label="Effacer la recherche" className="absolute right-0 top-0 grid size-11 place-items-center text-muted hover:text-ink">
          <X className="size-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
