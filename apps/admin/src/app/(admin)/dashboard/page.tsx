import type { Metadata } from 'next';
import { Badge, Card, PageHeader } from '@devispro/ui';
import type { AdminStats } from '@devispro/db';
import { supabaseServer } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Tableau de bord' };

const PLAN_LABEL: Record<string, string> = { free: 'Gratuit', starter: 'Starter', pro: 'Pro', enterprise: 'Entreprise' };

export default async function DashboardPage() {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc('admin_dashboard_stats');
  if (error || !data) {
    return (
      <>
        <PageHeader title="Tableau de bord" />
        <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          Impossible de charger les statistiques. Vérifiez que les migrations 0001 et 0002 sont appliquées et que votre compte est dans platform_admins.
        </p>
      </>
    );
  }
  const s = data as unknown as AdminStats;

  return (
    <>
      <PageHeader title="Tableau de bord" description="Vue d'ensemble de la plateforme (chiffres agrégés uniquement)." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Entreprises" value={s.tenants_total} sub={s.tenants_suspended > 0 ? `${s.tenants_suspended} suspendue(s)` : undefined} />
        <Stat label="Utilisateurs" value={s.users_total} />
        <Stat label="Devis créés" value={s.quotes_total} />
        <Stat label="Conversations ouvertes" value={s.open_threads} tone={s.open_threads > 0 ? 'warning' : undefined} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Répartition par plan</h2>
          <ul className="space-y-2.5">
            {Object.entries(s.tenants_by_plan).map(([plan, n]) => (
              <li key={plan} className="flex items-center justify-between text-sm">
                <Badge tone={plan === 'free' ? 'neutral' : 'brand'}>{PLAN_LABEL[plan] ?? plan}</Badge>
                <span className="font-semibold tabular-nums">{n}</span>
              </li>
            ))}
            {Object.keys(s.tenants_by_plan).length === 0 ? <li className="text-sm text-muted">Aucune entreprise.</li> : null}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Licences</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted">Disponibles</p>
              <p className="text-2xl font-bold tabular-nums">{s.licenses_available}</p>
            </div>
            <div>
              <p className="text-muted">Activées</p>
              <p className="text-2xl font-bold tabular-nums">{s.licenses_redeemed}</p>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: number; sub?: string; tone?: 'warning' }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${tone === 'warning' ? 'text-amber-600 dark:text-amber-400' : ''}`}>{value}</p>
      {sub ? <p className="text-xs text-muted">{sub}</p> : null}
    </Card>
  );
}
