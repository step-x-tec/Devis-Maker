import Link from 'next/link';
import { AlertTriangle, ChevronRight, FilePlus2, FileText, HardHat, PiggyBank, Send, type LucideIcon } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Glyph, IconTile, LIFT, Picto, Progress, cn } from '@devispro/ui';
import { QUOTE_STATUS_LABEL, formatMoney, formatRelative, usagePercent, type QuoteStatus } from '@devispro/core';
import { Amount } from '../amount';
import { CountUp } from './count-up';
import { QUOTE_STATUS_ICON } from '@/lib/icons';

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
  /** Factures en retard, les plus anciennes d'abord (3 au plus) : ce qu'il faut relancer en premier. */
  lateInvoices: { id: string; number: string; label: string; daysLate: number; due: number; whatsappHref: string }[];
  /** Devis envoyés, sans réponse. */
  pendingCount: number;
  pendingTotal: number;
  draftCount: number;
  acceptedTotal: number;
  /** Devis envoyés depuis plus de 7 jours sans réponse : à relancer. */
  followUpCount: number;
  followUpTotal: number;
  /** Mois en cours : argent reçu des clients, dépenses de chantier saisies. */
  month: { label: string; collected: number; spent: number };
  projectsActive: number;
  projectsLate: number;
  projectsLoss: number;
  /** Marge à date (hors taxes) des chantiers dont le chiffre est interprétable. */
  margin: { total: number; pct: number | null; known: number };
  /** Chantiers qui demandent l'attention d'abord (5 au plus). */
  projects: { id: string; name: string; pct: number; due_on: string | null; late: boolean; verdict: 'profit' | 'loss' | 'unknown'; margin: number; marginPct: number | null }[];
  recent: { id: string; number: string; title: string; status: QuoteStatus; total: number; currency: string; created_at: string }[];
  plan: { name: string; until: string | null; usage: { label: string; used: number; limit: number | null }[] };
}

/** Accueil : ce qui demande une action d'abord (encaisser, relancer, avancer), l'historique ensuite. */
export function DashboardView({ d }: { d: DashboardData }) {
  const cur = d.currency;
  return (
    <div className="space-y-3 sm:space-y-5">
      <Hero d={d} />

      <section aria-label="L'essentiel" className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Tile
          href="/devis"
          icon={Send}
          label="Devis à relancer"
          value={String(d.followUpCount)}
          hint={
            d.followUpCount > 0
              ? `${formatMoney(d.followUpTotal, cur)} sans réponse depuis plus de 7 jours`
              : d.pendingCount > 0
                ? `${d.pendingCount} en attente de réponse (${formatMoney(d.pendingTotal, cur)})`
                : d.draftCount > 0
                  ? `${d.draftCount} brouillon${d.draftCount > 1 ? 's' : ''} à envoyer`
                  : 'Tout est traité'
          }
          alert={d.followUpCount > 0}
        />
        <Tile
          href="/chantiers"
          icon={HardHat}
          label="Chantiers en cours"
          value={String(d.projectsActive)}
          hint={d.projectsActive === 0 ? 'Aucun chantier' : d.projectsLate > 0 ? `${d.projectsLate} en retard` : 'Aucun retard'}
          alert={d.projectsLate > 0}
        />
        <Tile
          href="/rapports"
          icon={PiggyBank}
          label="Marge des chantiers"
          amount={d.margin.known > 0 ? { value: d.margin.total, currency: cur } : undefined}
          value={d.margin.known > 0 ? undefined : '—'}
          hint={
            d.margin.known === 0
              ? 'Notez les dépenses des chantiers pour la voir'
              : d.projectsLoss > 0
                ? `${d.projectsLoss} chantier${d.projectsLoss > 1 ? 's' : ''} perdent de l'argent`
                : `${(d.margin.pct ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % du travail réalisé, hors taxes`
          }
          alert={d.projectsLoss > 0}
          tone={d.margin.known > 0 && d.margin.total >= 0 ? 'success' : undefined}
          wide
        />
        <Tile href="/devis" icon={FileText} label="Devis acceptés" amount={{ value: d.acceptedTotal, currency: cur }} hint="Total des devis acceptés" tone="success" wide />
      </section>

      <div className="grid grid-cols-1 gap-3 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-3 sm:space-y-5">
          {d.projectsActive > 0 ? (
            <Card>
              <SectionHeader icon={HardHat} title="Chantiers en cours" href="/chantiers" />
              <ul className="divide-y divide-line">
                {d.projects.map((p) => (
                  <li key={p.id}>
                    <Link href={`/chantiers/${p.id}`} className="-mx-2 block rounded-lg px-2 py-3 transition-colors hover:bg-ink/[0.04]">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <span className="num shrink-0 text-sm font-semibold">{p.pct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %</span>
                      </div>
                      <div className="mt-1.5">
                        <Progress value={p.pct} tone={p.late ? 'danger' : p.pct >= 100 ? 'success' : 'brand'} label={`Avancement : ${p.name}`} />
                      </div>
                      {p.verdict !== 'unknown' ? (
                        <p className={cn('mt-1 text-xs font-medium', p.verdict === 'loss' ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-400')}>
                          {p.verdict === 'loss' ? `Perd de l'argent : ${formatMoney(p.margin, cur)} à ce stade` : `Marge ${formatMoney(p.margin, cur)}${p.marginPct !== null ? ` (${p.marginPct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %)` : ''}`}
                        </p>
                      ) : null}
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
              <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm text-brand-700 dark:text-brand-300">
                {d.projectsActive > d.projects.length ? (
                  <Link href="/chantiers" className="inline-flex min-h-11 items-center hover:underline">
                    Voir les {d.projectsActive} chantiers
                  </Link>
                ) : (
                  <span />
                )}
                <Link href="/rapports" className="inline-flex min-h-11 items-center hover:underline">
                  Rentabilité détaillée
                </Link>
              </div>
            </Card>
          ) : null}

          <Card>
            <SectionHeader icon={FileText} title="Derniers devis" href="/devis" />
            {d.recent.length > 0 ? (
              <ul className="divide-y divide-line">
                {d.recent.map((q) => (
                  <li key={q.id}>
                    <Link href={`/devis/${q.id}`} className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-ink/[0.04]">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{q.title}</p>
                        <p className="text-xs text-muted">
                          {q.number} · {formatRelative(q.created_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Amount value={q.total} currency={q.currency} className="text-sm font-semibold" />
                        <Badge tone={STATUS_TONE[q.status]} icon={QUOTE_STATUS_ICON[q.status]}>{QUOTE_STATUS_LABEL[q.status]}</Badge>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                art="quotes"
                title="Aucun devis pour l'instant"
                description="Créez votre premier devis en moins d'une minute."
                action={
                  d.canWrite ? (
                    <Link href="/devis?nouveau=1">
                      <Button icon={FilePlus2}>Créer un devis</Button>
                    </Link>
                  ) : undefined
                }
              />
            )}
          </Card>
        </div>

        <PlanCard plan={d.plan} />
      </div>
    </div>
  );
}

/** Plan : sans plafond, une ligne suffit ; avec des limites, une jauge par ressource. */
function PlanCard({ plan }: { plan: DashboardData['plan'] }) {
  const limited = plan.usage.filter((u) => u.limit !== null);
  const until = plan.until ? ` · jusqu'au ${new Date(plan.until).toLocaleDateString('fr-FR')}` : '';
  if (limited.length === 0) {
    return (
      <Card className="flex h-fit min-w-0 items-center justify-between gap-3 !py-3">
        <p className="min-w-0 text-sm">
          <span className="font-semibold">Plan {plan.name}</span>
          <span className="text-muted"> · sans limite{until}</span>
        </p>
        <Link href="/licence" className="inline-flex min-h-11 shrink-0 items-center text-sm text-brand-700 hover:underline dark:text-brand-300">
          Gérer
        </Link>
      </Card>
    );
  }
  return (
    <Card className="h-fit min-w-0">
      <h2 className="font-semibold">Votre plan</h2>
      <p className="mb-4 mt-0.5 text-sm text-muted">
        {plan.name}
        {until}
      </p>
      <div className="space-y-3.5">
        {plan.usage.map((u) => {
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
  );
}

function SectionHeader({ icon, title, href }: { icon: LucideIcon; title: string; href: string }) {
  return (
    <div className="mb-1 flex items-center justify-between">
      <h2 className="flex items-center gap-2 text-base font-bold tracking-[-0.01em]">
        <Glyph icon={icon} className="size-6" />
        {title}
      </h2>
      <Link href={href} className="inline-flex min-h-11 items-center gap-0.5 text-sm text-brand-700 hover:underline dark:text-brand-300">
        Tout voir <ChevronRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

function Hero({ d }: { d: DashboardData }) {
  const cur = d.currency;
  return (
    <section aria-label="À encaisser" className="slab overflow-hidden rounded-xl border border-slab-line shadow-md">
      <div aria-hidden className="hazard h-1.5" />
      <div className="grid gap-4 p-4 sm:gap-6 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-10">
        <div className="min-w-0">
          <Link href="/factures" className="inline-flex items-center gap-1.5 text-sm font-medium text-slab-muted hover:text-slab-ink">
            <Picto name="money" className="size-7" /> <span className="text-base font-semibold text-slab-ink">À encaisser</span> <ChevronRight className="size-4" aria-hidden />
          </Link>
          <p className="mt-2 text-[2.25rem] font-extrabold leading-none tracking-[-0.035em] sm:text-[3.25rem]" aria-label={formatMoney(d.toCollect, cur)}>
            <CountUp value={d.toCollect} currency={cur} />
          </p>
          <p className="mt-2 text-sm text-slab-muted sm:mt-3">
            {d.overdueCount > 0
              ? `Dont ${formatMoney(d.overdue, cur)} en retard sur ${d.overdueCount} facture${d.overdueCount > 1 ? 's' : ''}.`
              : d.toCollect > 0
                ? 'Toutes les factures émises sont dans les délais.'
                : 'Aucune facture émise en attente de paiement.'}
          </p>
          {/* Mois en cours : 3 colonnes même sur téléphone (le libellé du mois remplace « ce mois » de chaque ligne) */}
          <p className="mt-4 text-xs capitalize text-slab-muted sm:hidden">{d.month.label}</p>
          <dl className="mt-1 grid grid-cols-3 gap-2 border-t border-slab-line pt-3 text-sm sm:mt-5 sm:gap-3 sm:pt-4">
            <div className="min-w-0">
              <dt className="truncate text-slab-muted" title={d.month.label}>
                Reçu<span className="max-sm:hidden"> ce mois</span>
              </dt>
              <dd className="mt-0.5 font-semibold text-emerald-300"><Amount value={d.month.collected} currency={cur} /></dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-slab-muted">
                Dépensé<span className="max-sm:hidden"> ce mois</span>
              </dt>
              <dd className="mt-0.5 font-semibold"><Amount value={d.month.spent} currency={cur} /></dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-slab-muted">
                Solde<span className="max-sm:hidden"> du mois</span>
              </dt>
              <dd className={cn('mt-0.5 font-semibold', d.month.collected - d.month.spent < 0 && 'text-red-300')}><Amount value={d.month.collected - d.month.spent} currency={cur} /></dd>
            </div>
          </dl>
        </div>

        {d.lateInvoices.length > 0 ? (
          <div className="min-w-0">
            <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-amber-300">
              <AlertTriangle className="size-4" aria-hidden /> À relancer en premier
            </p>
            <ul className="divide-y divide-slab-line">
              {d.lateInvoices.map((i) => (
                <li key={i.id} className="-mx-2 flex items-center gap-1 rounded-md px-2 transition-colors hover:bg-white/5">
                  <Link href="/factures" className="flex min-w-0 flex-1 items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{i.number}</span>
                      <span className="block truncate text-xs text-slab-muted">
                        {i.label} · {i.daysLate} j de retard
                      </span>
                    </span>
                    <Amount value={i.due} currency={cur} className="shrink-0 text-sm font-semibold" />
                  </Link>
                  <a
                    href={i.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Relancer sur WhatsApp : ${i.number}`}
                    title="Relancer sur WhatsApp"
                    className="grid size-11 shrink-0 place-items-center rounded-lg text-slab-muted hover:bg-white/10 hover:text-white sm:size-9"
                  >
                    <Send className="size-4" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-3 self-center rounded-lg border border-slab-line bg-white/[0.03] p-3 sm:p-4">
            <Picto name="check" className="size-9 shrink-0 animate-check sm:size-10" />
            <p className="text-sm">
              <span className="block font-semibold">{d.toCollect > 0 ? 'Aucun retard de paiement' : 'Rien à relancer'}</span>
              <span className="text-slab-muted">{d.toCollect > 0 ? 'Chaque facture est dans son délai.' : 'Émettez une facture depuis un devis accepté.'}</span>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function Tile({ href, icon, label, value, amount, hint, alert, tone, wide }: { href: string; icon: LucideIcon; label: string; value?: string; amount?: { value: number; currency: string }; hint: string; alert?: boolean; tone?: 'success'; wide?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        'block min-w-0 border border-l-4 border-line bg-surface p-3 shadow-sm [border-radius:var(--radius-xl)] sm:p-4',
        alert ? 'border-l-red-600' : tone === 'success' ? 'border-l-emerald-600' : 'border-l-brand-600',
        wide && 'col-span-2 sm:col-span-1',
        LIFT,
      )}
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        <IconTile icon={icon} size="sm" tone={alert ? 'danger' : tone === 'success' ? 'success' : 'brand'} className="size-9" />
        {label}
      </p>
      <p className={cn('mt-3 text-[1.75rem] font-extrabold leading-none tracking-[-0.03em] sm:text-3xl', tone === 'success' && 'text-emerald-700 dark:text-emerald-400', alert && 'text-red-700 dark:text-red-300')}>
        {amount ? <Amount value={amount.value} currency={amount.currency} /> : <span className="num">{value}</span>}
      </p>
      <p className={cn('mt-2 flex items-start gap-1 text-xs leading-snug', alert ? 'font-medium text-red-700 dark:text-red-300' : 'text-muted')}>
        {alert ? <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden /> : null}
        <span>{hint}</span>
      </p>
    </Link>
  );
}
