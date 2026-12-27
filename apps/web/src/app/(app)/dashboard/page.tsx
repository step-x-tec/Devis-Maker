import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { PageHeader, Skeleton, buttonClass } from '@devispro/ui';
import { invoiceState, profitTotals, reminderMessage, resolvePeriod, summarizeBilling, toIsoDate, whatsappNumber, whatsappUrl } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { loadProjectResults, sumSince } from '@/lib/dashboard-data';
import { DashboardView, type DashboardData } from '@/components/dashboard/dashboard-view';
import { CompanyTile } from '@/components/company-tile';

export const metadata: Metadata = { title: 'Accueil' };

export default async function DashboardPage() {
  const ctx = await getTenantContext();
  const now = new Date();
  const hour = now.getUTCHours();
  const day = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const today = day.charAt(0).toUpperCase() + day.slice(1);
  return (
    <>
      <PageHeader
        lead={<CompanyTile name={ctx.tenant.name} tenantId={ctx.tenant.id} version={ctx.logoVersion} className="size-11 sm:size-12" />}
        title={`${hour >= 18 || hour < 4 ? 'Bonsoir' : 'Bonjour'}${ctx.displayName ? ', ' + ctx.displayName : ''}`}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium text-ink">{ctx.tenant.name}</span>
            <span aria-hidden>·</span>
            <span>{today}</span>
          </span>
        }
        actions={
          ctx.canWrite ? (
            <>
              {/* Téléphone : la barre du haut est remplacée par ce titre, le geste le plus fréquent reste à portée */}
              <Link href="/devis?nouveau=1" aria-label="Nouveau devis" title="Nouveau devis" className={buttonClass('primary', 'md', '!h-10 !w-10 !px-0 sm:hidden')}>
                <Plus className="size-5" aria-hidden />
              </Link>
              <Link href="/devis?nouveau=1" className={buttonClass('primary', 'md', 'max-sm:hidden lg:hidden')}>
                <Plus className="size-4" aria-hidden /> Nouveau devis
              </Link>
            </>
          ) : undefined
        }
        sticky={false}
        className="mb-3 sm:mb-5"
      />
      {/* Le squelette s'affiche immédiatement ; les chiffres arrivent dès qu'ils sont prêts (streaming) */}
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardData />
      </Suspense>
    </>
  );
}

function DashboardSkeleton() {
  // Même silhouette que l'accueil réel : dalle, trois repères, deux colonnes
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Chargement de l'accueil">
      <div className="overflow-hidden rounded-xl border border-line">
        <div aria-hidden className="hazard h-1.5 opacity-40" />
        <div className="space-y-3 bg-surface p-5 sm:p-6">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-11 w-64 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[6.25rem]" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Skeleton className="h-72" />
        <Skeleton className="hidden h-48 lg:block" />
      </div>
    </div>
  );
}

async function DashboardData() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tid = ctx.tenant.id;
  const today = toIsoDate();

  const month = resolvePeriod('month', today);
  const [clientsCount, membersCount, recent, statuses, plan, invoices, activeProjects, collectedMonth, spentMonth] = await Promise.all([
    supabase.from('clients').select('*', { count: 'exact', head: true }).eq('tenant_id', tid).is('deleted_at', null),
    supabase.from('memberships').select('*', { count: 'exact', head: true }).eq('tenant_id', tid),
    supabase.from('quotes').select('id, number, title, status, total, currency, created_at').eq('tenant_id', tid).order('created_at', { ascending: false }).limit(5),
    supabase.from('quotes').select('status, total, issued_on').eq('tenant_id', tid).limit(1000),
    supabase.from('plans').select('name, max_quotes, max_clients, max_members').eq('code', ctx.plan).single(),
    supabase.from('invoices').select('id, number, label, status, total, paid, due_on, quote_id').eq('tenant_id', tid).eq('status', 'issued').limit(1000),
    supabase.from('projects').select('id, name, status, quote_id, started_on, due_on').eq('tenant_id', tid).eq('status', 'active').order('due_on', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false }).limit(60),
    sumSince(supabase, 'payments', 'paid_on', 'amount', tid, month.from!),
    sumSince(supabase, 'project_expenses', 'incurred_on', 'amount', tid, month.from!),
  ]);

  const active = activeProjects.data ?? [];
  const all = statuses.data ?? [];
  const issued = (invoices.data ?? []).map((i) => ({ status: i.status, total: Number(i.total), paid: Number(i.paid), due_on: i.due_on }));
  const billing = summarizeBilling(0, issued, today);
  const sent = all.filter((q) => q.status === 'sent');
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  // Devis envoyés restés sans réponse depuis plus de 7 jours : à relancer
  const weekAgo = toIsoDate(new Date(todayMs - 7 * 86_400_000));
  const toFollow = sent.filter((q) => q.issued_on !== null && q.issued_on <= weekAgo);
  const lateTop = (invoices.data ?? [])
    .map((i) => ({ id: i.id, number: i.number ?? 'Facture', label: i.label, due_on: i.due_on, total: Number(i.total), paid: Number(i.paid), status: i.status, quote_id: i.quote_id }))
    .filter((i) => invoiceState(i, today) === 'overdue' && i.due_on)
    .sort((a, b) => (a.due_on! < b.due_on! ? -1 : 1))
    .slice(0, 3);

  // Deux lectures indépendantes en parallèle : résultats des chantiers (avancement, marge) et relances WhatsApp prêtes
  const loadLateInvoices = async () => {
    // Relance WhatsApp prête : client, numéro et moyens de paiement lus seulement pour ces (au plus) trois factures
    const lateQuotes = lateTop.length ? ((await supabase.from('quotes').select('id, client_id').in('id', lateTop.map((i) => i.quote_id))).data ?? []) : [];
    const clientIds = [...new Set(lateQuotes.map((q) => q.client_id).filter((c): c is string => !!c))];
    const [lateClients, payProfile] = lateTop.length
      ? await Promise.all([
          clientIds.length ? supabase.from('clients').select('id, name, phone').in('id', clientIds) : Promise.resolve({ data: [] as { id: string; name: string; phone: string | null }[] }),
          supabase.from('company_profiles').select('payment_info').eq('tenant_id', tid).maybeSingle(),
        ])
      : [{ data: [] as { id: string; name: string; phone: string | null }[] }, { data: null }];
    const clientOfQuote = new Map(lateQuotes.map((q) => [q.id, (lateClients.data ?? []).find((c) => c.id === q.client_id) ?? null]));
    return lateTop.map((i) => {
      const daysLate = Math.max(1, Math.round((todayMs - Date.parse(`${i.due_on}T00:00:00Z`)) / 86_400_000));
      const due = Math.max(0, i.total - i.paid);
      const client = clientOfQuote.get(i.quote_id) ?? null;
      const text = reminderMessage({ company: ctx.tenant.name, client: client?.name ?? null, number: i.number, due, currency: ctx.tenant.currency, daysLate, payInfo: payProfile.data?.payment_info ?? null });
      return { id: i.id, number: i.number, label: i.label, daysLate, due, whatsappHref: whatsappUrl(whatsappNumber(client?.phone, ctx.tenant.country), text) };
    });
  };
  const [results, lateInvoices] = await Promise.all([loadProjectResults(supabase, active), loadLateInvoices()]);

  // Chantiers en cours : avancement et marge à date, même calcul que la fiche chantier et la page Rapports
  const dueById = new Map(active.map((p) => [p.id, p.due_on as string | null]));
  const rows = results.map((r) => {
    const due = dueById.get(r.id) ?? null;
    return { id: r.id, name: r.name, pct: r.progressPct, due_on: due, late: due !== null && due < today, verdict: r.verdict, margin: r.margin, marginPct: r.marginPct };
  });
  // Ce qui demande de l'attention d'abord : chantiers qui perdent de l'argent, puis ceux en retard, puis les plus proches de leur échéance
  const rank = (r: (typeof rows)[number]) => (r.verdict === 'loss' ? 0 : r.late ? 1 : 2);
  const ordered = [...rows].sort((a, b) => rank(a) - rank(b) || (a.due_on ?? '9999') .localeCompare(b.due_on ?? '9999'));
  const totals = profitTotals(results);

  const data: DashboardData = {
    currency: ctx.tenant.currency,
    canWrite: ctx.canWrite,
    toCollect: billing.toCollect,
    overdue: billing.overdue,
    lateInvoices,
    overdueCount: issued.filter((i) => invoiceState(i, today) === 'overdue').length,
    pendingCount: sent.length,
    pendingTotal: sent.reduce((s, q) => s + Number(q.total), 0),
    draftCount: all.filter((q) => q.status === 'draft').length,
    acceptedTotal: all.filter((q) => q.status === 'accepted').reduce((s, q) => s + Number(q.total), 0),
    followUpCount: toFollow.length,
    followUpTotal: toFollow.reduce((s, q) => s + Number(q.total), 0),
    month: { label: month.label, collected: collectedMonth, spent: spentMonth },
    projectsActive: rows.length,
    projectsLate: rows.filter((r) => r.late).length,
    projectsLoss: totals.counts.loss,
    margin: { total: totals.margin, pct: totals.marginPct, known: rows.length - totals.counts.unknown },
    projects: ordered.slice(0, 5),
    recent: (recent.data ?? []).map((q) => ({ ...q, total: Number(q.total) })),
    plan: {
      name: plan.data?.name ?? ctx.plan,
      until: ctx.tenant.plan_expires_at && !ctx.planExpired ? ctx.tenant.plan_expires_at : null,
      usage: [
        { label: 'Devis', used: all.length, limit: plan.data?.max_quotes ?? null },
        { label: 'Clients', used: clientsCount.count ?? 0, limit: plan.data?.max_clients ?? null },
        { label: 'Membres', used: membersCount.count ?? 0, limit: plan.data?.max_members ?? null },
      ],
    },
  };
  return <DashboardView d={data} />;
}
