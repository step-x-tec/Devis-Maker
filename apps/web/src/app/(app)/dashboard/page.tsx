import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Plus } from 'lucide-react';
import { Button, PageHeader, Skeleton } from '@devispro/ui';
import { invoiceState, summarizeBilling, toIsoDate } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { loadProjectsProgress } from '@/lib/projects-progress';
import { DashboardView, type DashboardData } from '@/components/dashboard/dashboard-view';

export const metadata: Metadata = { title: 'Accueil' };

export default async function DashboardPage() {
  const ctx = await getTenantContext();
  return (
    <>
      <PageHeader
        title={`Bonjour${ctx.displayName ? ', ' + ctx.displayName : ''}`}
        description={ctx.tenant.name}
        actions={
          ctx.canWrite ? (
            <Link href="/devis?nouveau=1">
              <Button size="md">
                <Plus className="size-4" aria-hidden /> Nouveau devis
              </Button>
            </Link>
          ) : null
        }
      />
      {/* Le squelette s'affiche immédiatement ; les chiffres arrivent dès qu'ils sont prêts (streaming) */}
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardData />
      </Suspense>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[5.5rem]" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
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

  const [clientsCount, membersCount, recent, statuses, plan, invoices, activeProjects] = await Promise.all([
    supabase.from('clients').select('*', { count: 'exact', head: true }).eq('tenant_id', tid).is('deleted_at', null),
    supabase.from('memberships').select('*', { count: 'exact', head: true }).eq('tenant_id', tid),
    supabase.from('quotes').select('id, number, title, status, total, currency, created_at').eq('tenant_id', tid).order('created_at', { ascending: false }).limit(5),
    supabase.from('quotes').select('status, total').eq('tenant_id', tid).limit(1000),
    supabase.from('plans').select('*').eq('code', ctx.plan).single(),
    supabase.from('invoices').select('status, total, paid, due_on').eq('tenant_id', tid).eq('status', 'issued').limit(1000),
    supabase.from('projects').select('id, name, quote_id, due_on', { count: 'exact' }).eq('tenant_id', tid).eq('status', 'active').order('due_on', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false }).limit(4),
  ]);

  // Avancement des chantiers affichés (4 au plus) : lecture seule, même calcul que la page Chantiers
  const shown = activeProjects.data ?? [];
  const quoteIds = shown.map((p) => p.quote_id);
  const discounts = quoteIds.length > 0 ? ((await supabase.from('quotes').select('id, discount_pct').in('id', quoteIds)).data ?? []) : [];
  const pctById = await loadProjectsProgress(supabase, shown, discounts);

  const all = statuses.data ?? [];
  const issued = (invoices.data ?? []).map((i) => ({ status: i.status, total: Number(i.total), paid: Number(i.paid), due_on: i.due_on }));
  const billing = summarizeBilling(0, issued, today);
  const sent = all.filter((q) => q.status === 'sent');

  const data: DashboardData = {
    currency: ctx.tenant.currency,
    canWrite: ctx.canWrite,
    toCollect: billing.toCollect,
    overdue: billing.overdue,
    overdueCount: issued.filter((i) => invoiceState(i, today) === 'overdue').length,
    pendingCount: sent.length,
    pendingTotal: sent.reduce((s, q) => s + Number(q.total), 0),
    draftCount: all.filter((q) => q.status === 'draft').length,
    acceptedTotal: all.filter((q) => q.status === 'accepted').reduce((s, q) => s + Number(q.total), 0),
    projectsActive: activeProjects.count ?? shown.length,
    projects: shown.map((p) => ({ id: p.id, name: p.name, pct: pctById[p.id] ?? 0, due_on: p.due_on, late: p.due_on !== null && p.due_on < today })),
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
