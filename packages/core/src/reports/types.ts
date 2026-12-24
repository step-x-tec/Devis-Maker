/** Lignes lues en base, réduites aux colonnes utiles aux rapports (aucune donnée de contact client, aucune clé). */
import type { ComponentKind } from '../pricing';
import type { QuoteStatus } from '../domain';

export interface ReportProject {
  id: string;
  name: string;
  status: 'active' | 'paused' | 'done';
  quote_id: string;
  started_on: string;
  due_on: string | null;
}
export interface ReportQuote {
  id: string;
  client_id: string | null;
  number: string;
  title: string;
  status: QuoteStatus;
  currency: string;
  discount_pct: number;
  /** TTC. */
  total: number;
  issued_on: string;
}
export interface ReportItem {
  id: string;
  quote_id: string;
  label: string;
  unit: string;
  qty: number;
  unit_price: number;
  kind?: 'article' | 'labor';
  pct?: number | null;
  /** Fourni par le client : hors total, hors dépenses prévues. */
  client_supplied?: boolean | null;
  breakdown?: unknown;
}
export interface ReportProgress {
  item_id: string;
  project_id: string;
  pct: number;
  qty_purchased: number;
  qty_used: number;
}
export interface ReportExpense {
  project_id: string;
  incurred_on: string;
  kind: ComponentKind;
  label: string;
  amount: number;
  qty: number | null;
  unit: string | null;
  supplier: string | null;
}
export interface ReportInvoice {
  id: string;
  quote_id: string;
  status: 'planned' | 'issued' | 'void';
  total: number;
  paid: number;
  issued_on: string | null;
  due_on: string | null;
}
export interface ReportPayment {
  invoice_id: string;
  paid_on: string;
  amount: number;
  method: 'cash' | 'mobile_money' | 'bank_transfer' | 'cheque';
}
/** Ligne d'un avenant ACCEPTÉ (marché = devis + avenants) ; `ReportQuote.total` inclut déjà le total TTC de ces avenants. */
export interface ReportAmendmentLine {
  id: string;
  quote_id: string;
  qty: number;
  unit_price: number;
  sign: 1 | -1;
  pct: number;
}
export interface ReportData {
  projects: ReportProject[];
  quotes: ReportQuote[];
  items: ReportItem[];
  progress: ReportProgress[];
  expenses: ReportExpense[];
  invoices: ReportInvoice[];
  payments: ReportPayment[];
  clients: { id: string; name: string }[];
  amendmentLines?: ReportAmendmentLine[];
}
