import { normalize } from '../translation/text';
import { ELECTRICITE } from './electricite';
import { FINITIONS } from './finitions';
import { GROS_OEUVRE } from './gros-oeuvre';
import { PLOMBERIE } from './plomberie';
import type { BuiltinTemplate, TemplateTrade } from './types';

export * from './types';

export const BUILTIN_TEMPLATES: readonly BuiltinTemplate[] = [...GROS_OEUVRE, ...ELECTRICITE, ...PLOMBERIE, ...FINITIONS];

export function templatesByTrade(trade: TemplateTrade): readonly BuiltinTemplate[] {
  return BUILTIN_TEMPLATES.filter((t) => t.trade === trade);
}

export function findBuiltinTemplate(id: string): BuiltinTemplate | undefined {
  return BUILTIN_TEMPLATES.find((t) => t.id === id);
}

export interface CatalogPrice {
  label: string;
  unit: string;
  unit_price: number;
}

export interface TemplateQuoteLine {
  label: string;
  unit: string;
  qty: number;
  unit_price: number;
  /** true si le prix vient de la bibliothèque de l'entreprise */
  priced: boolean;
}

const key = (label: string, unit: string): string => `${normalize(label)}|${normalize(unit)}`;

/** Transforme un modèle intégré en lignes de devis ; reprend le prix de la bibliothèque quand désignation + unité existent. */
export function linesFromTemplate(template: BuiltinTemplate, catalog: readonly CatalogPrice[]): TemplateQuoteLine[] {
  const prices = new Map<string, number>();
  for (const c of catalog) prices.set(key(c.label, c.unit), c.unit_price);
  return template.lines.map((line) => {
    const price = prices.get(key(line.label, line.unit));
    return { label: line.label, unit: line.unit, qty: line.qty, unit_price: price ?? 0, priced: price !== undefined };
  });
}
