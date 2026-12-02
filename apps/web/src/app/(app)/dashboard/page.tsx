import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { FileText, Plus, Users } from 'lucide-react';
import { Badge, Button, Card, EmptyState, PageHeader, Progress, Skeleton } from '@devispro/ui';
import { QUOTE_STATUS_LABEL, formatMoney, formatRelative, usagePercent, type QuoteStatus } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Accueil' };

const STATUS_TONE: Record<QuoteStatus, 'neutral' | 'info' | 'success' | 'danger' | 'warning'> = {
  draft: 'neutral',
  sent: 'info',
  accepted: 'success',
  rejected: 'danger',
  expired: 'warning',
};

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
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

async function DashboardData() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const tid = ctx.tenant.id;

  const [clientsCount, membersCount, recent, statuses, plan] = await Promise.all([
    supabase.from('clients').select('*', { count: 'exact', head: true }).eq('tenant_id', tid).is('deleted_at', null),
    supabase.from('memberships').select('*', { count: 'exact', head: true }).eq('tenant_id', tid),
    supabase.from('quotes').select('id, number, title, status, total, currency, created_at').eq('tenant_id', tid).order('created_at', { ascending: false }).limit(6),
    supabase.from('quotes').select('status, total').eq('tenant_id', tid).limit(1000),
    supabase.from('plans').select('*').eq('code', ctx.plan).single(),
  ]);

  const all = statuses.data ?? [];
  const acceptedTotal = all.filter((q) => q.status === 'accepted').reduce((s, q) => s + Number(q.total), 0);
  const pendingTotal = all.filter((q) => q.status === 'sent').reduce((s, q) => s + Number(q.total), 0);
  const inProgress = all.filter((q) => q.status === 'draft' || q.status === 'sent').length;
  const cur = ctx.tenant.currency;

  const usage = [
    { label: 'Devis', used: all.length, limit: plan.data?.max_quotes ?? null },
    { label: 'Clients', used: clientsCount.count ?? 0, limit: plan.data?.max_clients ?? null },
    { label: 'Membres', used: membersCount.count ?? 0, limit: plan.data?.max_members ?? null },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Devis acceptés" value={formatMoney(acceptedTotal, cur)} tone="success" />
        <Stat label="En attente de réponse" value={formatMoney(pendingTotal, cur)} />
        <Stat label="Devis en cours" value={String(inProgress)} />
        <Stat label="Clients" value={String(clientsCount.count ?? 0)} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Derniers devis</h2>
            <Link href="/devis" className="text-sm text-brand-700 hover:underline dark:text-brand-300">
              Tout voir
            </Link>
          </div>
          {recent.data && recent.data.length > 0 ? (
            <ul className="divide-y divide-line">
              {recent.data.map((q) => (
                <li key={q.id}>
                  <Link href={`/devis/${q.id}`} className="flex items-center justify-between gap-3 py-3 hover:opacity-80">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{q.title}</p>
                      <p className="text-xs text-muted">
                        {q.number} · {formatRelative(q.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm font-semibold tabular-nums">{formatMoney(Number(q.total), q.currency)}</span>
                      <Badge tone={STATUS_TONE[q.status]}>{QUOTE_STATUS_LABEL[q.status]}</Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<FileText className="size-8" />}
              title="Aucun devis pour l'instant"
              description="Créez votre premier devis en moins d'une minute."
              action={
                ctx.canWrite ? (
                  <Link href="/devis?nouveau=1">
                    <Button>Créer un devis</Button>
                  </Link>
                ) : undefined
              }
            />
          )}
        </Card>

        <Card className="h-fit">
          <h2 className="mb-3 font-semibold">Votre plan</h2>
          <p className="mb-4 text-sm text-muted">
            {plan.data?.name ?? ctx.plan}
            {ctx.tenant.plan_expires_at && !ctx.planExpired
              ? ` · jusqu'au ${new Date(ctx.tenant.plan_expires_at).toLocaleDateString('fr-FR')}`
              : ''}
          </p>
          <div className="space-y-3.5">
            {usage.map((u) => {
              const pct = usagePercent(u.used, u.limit);
              return (
                <div key={u.label}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span>{u.label}</span>
                    <span className="text-muted">
                      {u.used} / {u.limit === null ? '∞' : u.limit}
                    </span>
                  </div>
                  <Progress value={pct ?? 0} tone={pct !== null && pct >= 100 ? 'danger' : 'brand'} />
                </div>
              );
            })}
          </div>
          <Link href="/licence" className="mt-4 inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline dark:text-brand-300">
            <Users className="size-4" aria-hidden /> Gérer mon plan
          </Link>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'success' }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 truncate text-lg font-semibold tabular-nums sm:text-xl ${tone === 'success' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
        {value}
      </p>
    </Card>
  );
}
