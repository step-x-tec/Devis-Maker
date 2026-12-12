import type { Metadata } from 'next';
import { lookupRfq } from '@/lib/rfq-public';
import { SupplierForm } from '@/components/price-requests/supplier-form';

// Page publique (fournisseur sans compte). Le jeton est dans l'adresse : jamais indexée, jamais transmise en Referer.
export const metadata: Metadata = { title: 'Demande de prix', robots: { index: false, follow: false }, referrer: 'no-referrer' };

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto min-h-dvh w-full max-w-2xl px-4 py-6 sm:py-10">{children}</main>;
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Shell>
      <div className="rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-lg font-semibold">{title}</h1>
        <div className="mt-2 space-y-2 text-sm text-muted">{children}</div>
      </div>
    </Shell>
  );
}

export default async function SupplierPricePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await lookupRfq(token);

  if (!found.ok) {
    return found.reason === 'not_found' ? (
      <Notice title="Lien introuvable">
        <p>Ce lien de demande de prix est incorrect ou a été supprimé. Vérifiez que vous l'avez copié en entier, ou demandez-en un nouveau à votre client.</p>
      </Notice>
    ) : (
      <Notice title="Service momentanément indisponible">
        <p>Impossible de charger la demande pour le moment. Réessayez dans quelques minutes.</p>
      </Notice>
    );
  }

  const v = found.view;
  const contact = [v.company.phone, v.company.email].filter(Boolean).join(' · ');
  if (v.state === 'expired' || v.state === 'revoked') {
    return (
      <Notice title={v.state === 'expired' ? 'Ce lien a expiré' : "Cette demande n'est plus active"}>
        <p>
          {v.state === 'expired' ? 'Le délai pour répondre est dépassé.' : "L'entreprise a retiré cette demande de prix."} Contactez {v.company.name ?? 'l\'entreprise'}
          {contact ? ` (${contact})` : ''} pour obtenir un nouveau lien.
        </p>
      </Notice>
    );
  }

  return (
    <Shell>
      <SupplierForm token={token} view={v} />
    </Shell>
  );
}
