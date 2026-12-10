import Link from 'next/link';
import { AlertTriangle, ChevronRight, FileText, HardHat, Receipt, Send } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Progress, cn } from '@devispro/ui';
import { QUOTE_STATUS_LABEL, formatMoney, formatRelative, usagePercent, type QuoteStatus } from '@devispro/core';

const STATUS_TONE: Record<QuoteStatus, 'neutral' | 'info' | 'success' | 'danger' | 'warning'> = {
  draft: 'neutral',
  sent: 'info',
  accepted: 'success',
  rejected: 'danger',
  expired: 'warning',
};

export interface DashboardData {
  currency: string;
  canWrite: boolean;
  /** Factures émises : reste à encaisser, dont la part en retard. */
  toCollect: number;
  overdue: number;
  overdueCount: number;
  /** Devis envoyés, sans réponse. */
  pendingCount: number;
  pendingTotal: number;
  draftCount: number;
  acceptedTotal: number;
  projectsActive: number;
  projects: { id: string; name: string; pct: number; due_on: string | null; late: boolean }[];
  recent: { id: string; number: string; title: string; status: QuoteStatus; total: number; currency: string; created_at: string }[];
  plan: { name: string; until: string | null; usage: { label: string; used: number; limit: number | null }[] };
}

/** Accueil : ce qui demande une action d'abord (encaisser, relancer, avancer), l'historique ensuite. */
export function DashboardView({ d }: { d: DashboardData }) {
  const cur = d.currency;
  return (
    <div className="space-y-5">
      <section aria-label="À traiter" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          href="/factures"
          icon={<Receipt className="size-4" aria-hidden />}
          label="À encaisser"
          value={formatMoney(d.toCollect, cur)}
          hint={d.overdueCount > 0 ? `${formatMoney(d.overdue, cur)} en retard` : d.toCollect > 0 ? 'Aucun retard' : 'Rien en attente'}
          alert={d.overdueCount > 0}
        />
        <Tile
          href="/devis"
          icon={<Send className="size-4" aria-hidden />}
          label="Devis en attente"
          value={String(d.pendingCount)}
          hint={d.pendingCount > 0 ? formatMoney(d.pendingTotal, cur) + ' en jeu' : d.draftCount > 0 ? `${d.draftCount} brouillon${d.draftCount > 1 ? 's' : ''} à envoyer` : 'Tout est traité'}
        />
        <Tile
          href="/chantiers"
          icon={<HardHat className="size-4" aria-hidden />}
          label="Chantiers en cours"
          value={String(d.projectsActive)}
          hint={d.projectsActive > 0 ? `${d.projects.filter((p) => p.late).length} en retard` : 'Aucun chantier'}
          alert={d.projects.some((p) => p.late)}
        />
        <Tile href="/devis" icon={<FileText className="size-4" aria-hidden />} label="Devis acceptés" value={formatMoney(d.acceptedTotal, cur)} hint="Total des devis acceptés" tone="success" />
      </section>

      <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-5">
          {d.projectsActive > 0 ? (
            <Card>
              <SectionHeader title="Chantiers en cours" href="/chantiers" />
              <ul className="divide-y divide-line">
                {d.projects.map((p) => (
                  <li key={p.id}>
                    <Link href={`/chantiers/${p.id}`} className="block py-3 hover:bg-ink/[0.03]">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">{p.pct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %</span>
                      </div>
                      <div className="mt-1.5">
                        <Progress value={p.pct} tone={p.late ? 'danger' : 'brand'} label={`Avancement : ${p.name}`} />
                      </div>
                      {p.due_on ? (
                        <p className={cn('mt-1 text-xs', p.late ? 'font-medium text-red-700 dark:text-red-300' : 'text-muted')}>
                          {p.late ? 'Échéance dépassée : ' : 'Échéance : '}
                          {new Date(`${p.due_on}T00:00:00`).toLocaleDateString('fr-FR')}
                        </p>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
              {d.projectsActive > d.projects.length ? (
                <Link href="/chantiers" className="mt-1 block py-2 text-sm text-brand-700 hover:underline dark:text-brand-300">
                  Voir les {d.projectsActive} chantiers
                </Link>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <SectionHeader title="Derniers devis" href="/devis" />
            {d.recent.length > 0 ? (
              <ul className="divide-y divide-line">
                {d.recent.map((q) => (
                  <li key={q.id}>
                    <Link href={`/devis/${q.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-ink/[0.03]">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{q.title}</p>
                        <p className="text-xs text-muted">
                          {q.number} · {formatRelative(q.created_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-semibold tabular-nums">{formatMoney(q.total, q.currency)}</span>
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
                  d.canWrite ? (
                    <Link href="/devis?nouveau=1">
                      <Button>Créer un devis</Button>
                    </Link>
                  ) : undefined
                }
              />
            )}
          </Card>
        </div>

        <Card className="h-fit">
          <h2 className="font-semibold">Votre plan</h2>
          <p className="mb-4 mt-0.5 text-sm text-muted">
            {d.plan.name}
            {d.plan.until ? ` · jusqu'au ${new Date(d.plan.until).toLocaleDateString('fr-FR')}` : ''}
          </p>
          <div className="space-y-3.5">
            {d.plan.usage.map((u) => {
              const pct = usagePercent(u.used, u.limit);
              return (
                <div key={u.label}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span>{u.label}</span>
                    <span className="text-muted">
                      {u.used} / {u.limit === null ? '∞' : u.limit}
                    </span>
                  </div>
                  <Progress value={pct ?? 0} tone={pct !== null && pct >= 100 ? 'danger' : 'brand'} label={u.label} />
                </div>
              );
            })}
          </div>
          <Link href="/licence" className="mt-4 inline-flex min-h-11 items-center text-sm text-brand-700 hover:underline dark:text-brand-300">
            Gérer mon plan
          </Link>
        </Card>
      </div>
    </div>
  );
}

function SectionHeader({ title, href }: { title: string; href: string }) {
  return (
    <div className="mb-1 flex items-center justify-between">
      <h2 className="font-semibold">{title}</h2>
      <Link href={href} className="inline-flex min-h-11 items-center gap-0.5 text-sm text-brand-700 hover:underline dark:text-brand-300">
        Tout voir <ChevronRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

function Tile({ href, icon, label, value, hint, alert, tone }: { href: string; icon: React.ReactNode; label: string; value: string; hint: string; alert?: boolean; tone?: 'success' }) {
  return (
    <Link href={href} className="block min-w-0 border border-line bg-surface p-3.5 shadow-sm transition-colors hover:bg-ink/[0.03] sm:p-4 [border-radius:var(--radius-xl)]">
      <p className="flex items-center gap-1.5 text-xs text-muted">
        {icon}
        {label}
      </p>
      <p className={cn('mt-1.5 whitespace-nowrap text-base font-semibold tabular-nums sm:text-xl', tone === 'success' && 'text-emerald-700 dark:text-emerald-400')}>{value}</p>
      <p className={cn('mt-0.5 flex items-start gap-1 text-xs leading-snug', alert ? 'font-medium text-red-700 dark:text-red-300' : 'text-muted')}>
        {alert ? <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden /> : null}
        <span>{hint}</span>
      </p>
    </Link>
  );
}
