'use client';

import { BadgeCheck, CalendarClock, CircleDollarSign, FileText, Plus, Receipt, TriangleAlert, type LucideIcon } from 'lucide-react';
import * as React from 'react';
import Link from 'next/link';
import { Badge, Button, Card, EmptyState, IconTile, PageHeader, TabButton, buttonClass, cn } from '@devispro/ui';
import { Amount } from '../amount';
import { INVOICE_STATE_LABEL, formatDate, formatMoney, invoiceState, makeMatcher, toIsoDate, type InvoiceState } from '@devispro/core';
import { useTenant } from '../tenant-context';
import { useAllInvoices, type InvoiceRow } from '@/lib/billing-queries';
import { STATE_TONE } from './state-tone';
import { ListMore } from '../list-more';
import { SearchField } from '../search-field';
import { useProgressiveList } from '@/lib/use-progressive-list';
import { INVOICE_STATE_ICON } from '@/lib/icons';
import { useCreateIntent } from '@/lib/use-create-intent';
import { NewInvoiceDialog, type BillableQuote } from './new-invoice-dialog';

export interface QuoteInfo {
  number: string;
  title: string;
  currency: string;
  client: string | null;
}

type Filter = 'collect' | 'overdue' | 'paid' | 'planned';
const FILTERS: Array<[Filter, string, LucideIcon]> = [
  ['collect', 'À encaisser', CircleDollarSign],
  ['overdue', 'En retard', TriangleAlert],
  ['paid', 'Payées', BadgeCheck],
  ['planned', 'À émettre', CalendarClock],
];
const matches = (f: Filter, s: InvoiceState) =>
  f === 'collect' ? s === 'unpaid' || s === 'partial' || s === 'overdue' : f === 'overdue' ? s === 'overdue' : f === 'paid' ? s === 'paid' : s === 'planned';

/** Toutes les factures de l'entreprise : ce qu'il reste à encaisser, ce qui est en retard, ce qui est payé. */
export function InvoicesView({ initialInvoices, quoteInfo, billable }: { initialInvoices: InvoiceRow[]; quoteInfo: Record<string, QuoteInfo>; billable: BillableQuote[] }) {
  const { tenantId, currency: tenantCurrency, canWrite } = useTenant();
  const { data: invoices = [] } = useAllInvoices(tenantId, initialInvoices);
  const [today] = React.useState(() => toIsoDate());
  const [filter, setFilter] = React.useState<Filter>('collect');
  const [search, setSearch] = React.useState('');
  const deferred = React.useDeferredValue(search);
  const [creating, setCreating] = React.useState(false);
  useCreateIntent(() => setCreating(true), canWrite);

  const rows = React.useMemo(
    () => invoices.filter((i) => i.status !== 'void').map((i) => ({ inv: i, state: invoiceState(i, today) })),
    [invoices, today],
  );
  const counts = React.useMemo(() => {
    const c: Record<Filter, number> = { collect: 0, overdue: 0, paid: 0, planned: 0 };
    for (const r of rows) for (const [f] of FILTERS) if (matches(f, r.state)) c[f]++;
    return c;
  }, [rows]);

  // Totaux par devise : on n'additionne jamais des devises différentes
  const totals = React.useMemo(() => {
    const m = new Map<string, { collect: bigint; overdue: bigint; paid: bigint }>();
    for (const { inv, state } of rows) {
      if (inv.status !== 'issued') continue;
      const cur = quoteInfo[inv.quote_id]?.currency ?? tenantCurrency;
      const t = m.get(cur) ?? { collect: 0n, overdue: 0n, paid: 0n };
      const rest = BigInt(Math.round(inv.total * 100)) - BigInt(Math.round(inv.paid * 100));
      t.collect += rest;
      t.paid += BigInt(Math.round(inv.paid * 100));
      if (state === 'overdue') t.overdue += rest;
      m.set(cur, t);
    }
    return [...m.entries()];
  }, [rows, quoteInfo, tenantCurrency]);

  const shown = React.useMemo(() => {
    const match = makeMatcher(deferred);
    return rows.filter((r) => matches(filter, r.state) && match(r.inv.number, r.inv.label, quoteInfo[r.inv.quote_id]?.number, quoteInfo[r.inv.quote_id]?.title, quoteInfo[r.inv.quote_id]?.client));
  }, [rows, filter, deferred, quoteInfo]);
  const list = useProgressiveList(shown, `${filter}|${deferred}`);

  return (
    <>
      <PageHeader
        icon={Receipt}
        title="Factures"
        description="Ce que vos clients vous doivent, et ce qui est déjà encaissé. Les factures se préparent depuis un devis accepté."
        actions={
          canWrite ? (
            <Button icon={Plus} onClick={() => setCreating(true)}>
              Nouvelle facture
            </Button>
          ) : null
        }
      >
        {rows.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <SearchField className="min-w-[14rem] flex-1" value={search} onChange={setSearch} placeholder="Rechercher (numéro, client, devis)…" label="Rechercher une facture" />
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrer les factures">
              {FILTERS.map(([f, label, Icon]) => (
                <TabButton key={f} selected={filter === f} icon={Icon} onClick={() => setFilter(f)}>
                  {label} <span className="text-xs opacity-70">{counts[f]}</span>
                </TabButton>
              ))}
            </div>
          </div>
        ) : null}
      </PageHeader>

      {totals.map(([cur, t]) => (
        <div key={cur} className="mb-4 grid gap-2 sm:grid-cols-3 sm:gap-3">
          <Card className="flex items-baseline justify-between gap-3 p-3 sm:block sm:space-y-1 sm:p-4">
            <p className="flex items-center gap-1.5 text-xs text-muted"><CircleDollarSign className="size-3.5" aria-hidden />À encaisser</p>
            <p className="text-base font-semibold tabular-nums sm:text-lg"><Amount value={Number(t.collect) / 100} currency={cur} /></p>
          </Card>
          <Card className="flex items-baseline justify-between gap-3 p-3 sm:block sm:space-y-1 sm:p-4">
            <p className="flex items-center gap-1.5 text-xs text-muted"><TriangleAlert className="size-3.5" aria-hidden />En retard</p>
            <p className={cn('text-base font-semibold tabular-nums sm:text-lg', t.overdue > 0n && 'text-red-600 dark:text-red-400')}><Amount value={Number(t.overdue) / 100} currency={cur} /></p>
          </Card>
          <Card className="flex items-baseline justify-between gap-3 p-3 sm:block sm:space-y-1 sm:p-4">
            <p className="flex items-center gap-1.5 text-xs text-muted"><BadgeCheck className="size-3.5" aria-hidden />Déjà encaissé</p>
            <p className="text-base font-semibold tabular-nums text-emerald-600 sm:text-lg dark:text-emerald-400"><Amount value={Number(t.paid) / 100} currency={cur} /></p>
          </Card>
        </div>
      ))}

      {rows.length === 0 ? (
        <EmptyState
          art="invoices"
          title="Aucune facture pour l'instant"
          description="Ouvrez un devis accepté et choisissez « Facturation » : prévoyez l'acompte et le solde, émettez les factures, enregistrez les paiements reçus."
          action={
            canWrite && billable.length > 0 ? (
              <Button icon={Plus} onClick={() => setCreating(true)}>
                Nouvelle facture
              </Button>
            ) : (
              <Link href="/devis" className={buttonClass()}>
                <FileText className="size-4" aria-hidden /> Voir mes devis
              </Link>
            )
          }
        />
      ) : shown.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">{deferred.trim() ? `Aucune facture ne correspond à « ${deferred.trim()} ».` : 'Rien dans cette catégorie.'}</p>
      ) : (
        <>
        <Card className="p-0 sm:p-0">
        <ul className="divide-y divide-line">
          {list.shown.map(({ inv, state }) => {
            const q = quoteInfo[inv.quote_id];
            const cur = q?.currency ?? tenantCurrency;
            return (
              <li key={inv.id}>
                <Link href={`/devis/${inv.quote_id}/facturation`} className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 dark:hover:bg-white/[0.04]">
                  <IconTile icon={Receipt} tone="neutral" size="sm" className="max-sm:hidden" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {inv.number ? `${inv.number} · ` : ''}
                      {inv.label}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {q ? `${q.number}${q.client ? ` · ${q.client}` : ''}` : 'Devis'}
                      {inv.due_on ? ` · échéance ${formatDate(inv.due_on)}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                    <div className="text-right">
                      <p className="text-sm font-semibold"><Amount value={inv.total} currency={cur} /></p>
                      {inv.status === 'issued' && inv.paid > 0 ? <p className="text-xs text-muted tabular-nums">payé {formatMoney(inv.paid, cur)}</p> : null}
                    </div>
                    <Badge tone={STATE_TONE[state]} icon={INVOICE_STATE_ICON[state]}>{INVOICE_STATE_LABEL[state]}</Badge>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        </Card>
        <ListMore hasMore={list.hasMore} remaining={list.remaining} sentinelRef={list.sentinelRef} onMore={list.more} />
        </>
      )}
      <NewInvoiceDialog open={creating} quotes={billable} onClose={() => setCreating(false)} />
    </>
  );
}
