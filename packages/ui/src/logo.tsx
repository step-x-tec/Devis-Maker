import * as React from 'react';
import { cn } from './cn';

/**
 * Marque DevisPro : une plaque du bleu S.T.E.P-X dont le « D » est découpé comme une équerre de chantier,
 * avec un éclat rouge en bas à gauche (même geste que les éclats du logo S.T.E.P-X).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-9 shrink-0', className)}>
      <rect width="32" height="32" rx="6" className="fill-brand-600" />
      <path d="M9 7h8.5c4.7 0 7.5 3.1 7.5 9s-2.8 9-7.5 9H9V7Zm4 3.6v10.8h4.2c2.5 0 3.8-2 3.8-5.4s-1.3-5.4-3.8-5.4H13Z" fill="#fff" fillRule="evenodd" />
      <path d="M7 27.2 10.4 24.2H17l-3.4 3Z" fill="#e5252a" />
    </svg>
  );
}
