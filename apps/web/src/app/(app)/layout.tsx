import { AppShell } from '@/components/app-shell';
import { OfflineBannerLazy, OfflineSupportLazy } from '@/components/offline/offline-loader';
import { TenantProvider } from '@/components/tenant-context';
import { getTenantContext } from '@/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getTenantContext();
  return (
    <TenantProvider
      value={{
        userId: ctx.userId,
        tenantId: ctx.tenant.id,
        tenantName: ctx.tenant.name,
        role: ctx.role,
        plan: ctx.plan,
        currency: ctx.tenant.currency,
        country: ctx.tenant.country,
        canWrite: ctx.canWrite,
        canDelete: ctx.canDelete,
      }}
    >
      <OfflineSupportLazy userId={ctx.userId} tenantId={ctx.tenant.id} />
      <AppShell
        tenantName={ctx.tenant.name}
        tenantId={ctx.tenant.id}
        logoVersion={ctx.logoVersion}
        tenants={ctx.tenants}
        plan={ctx.plan}
        email={ctx.email}
      >
        <OfflineBannerLazy />
        {ctx.tenant.suspended_at ? (
          <p role="alert" className="no-print mb-4 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            Ce compte est suspendu : la consultation reste possible, mais les modifications sont désactivées.
            Contactez le support.
          </p>
        ) : ctx.planExpired ? (
          <p role="alert" className="no-print mb-4 rounded-xl bg-amber-500/15 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
            Votre abonnement a expiré : vous êtes revenu au plan Gratuit. Activez une clé dans « Plan » pour retrouver
            toutes les fonctions.
          </p>
        ) : null}
        {children}
      </AppShell>
    </TenantProvider>
  );
}
