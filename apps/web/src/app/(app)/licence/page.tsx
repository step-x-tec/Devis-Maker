import { KeyRound, MessageCircle } from 'lucide-react';
import type { Metadata } from 'next';
import { Badge, Card, PageHeader } from '@devispro/ui';
import { formatDate, formatMoney } from '@devispro/core';
import { getTenantContext } from '@/lib/session';
import { supabaseServer } from '@/lib/supabase/server';
import { RedeemForm } from '@/components/billing/redeem-form';
import { SUPPORT_WHATSAPP } from '@/lib/env';

export const metadata: Metadata = { title: 'Plan et licence' };

export default async function LicencePage() {
  const ctx = await getTenantContext();
  const supabase = await supabaseServer();
  const { data: plans } = await supabase.from('plans').select('*').order('sort_order');
  const isOwner = ctx.role === 'owner';

  return (
    <>
      <PageHeader
        icon={KeyRound}
        title="Plan et licence"
        description={
          ctx.tenant.plan_expires_at && !ctx.planExpired
            ? `Plan ${ctx.plan} actif jusqu'au ${formatDate(ctx.tenant.plan_expires_at)}`
            : `Plan ${ctx.plan}`
        }
      />

      <Card className="mb-6">
        <h2 className="mb-1 font-semibold">Activer une clé de licence</h2>
        <p className="mb-4 text-sm text-muted">
          Saisissez la clé reçue après votre achat. Elle est vérifiée par nos serveurs ; chaque clé n'est utilisable qu'une seule fois.
        </p>
        {isOwner ? (
          <RedeemForm />
        ) : (
          <p className="text-sm text-muted">Seul le propriétaire du compte peut activer une licence.</p>
        )}
      </Card>

      <h2 className="mb-3 font-semibold">Nos plans</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(plans ?? []).map((p) => (
          <Card key={p.code} className={p.code === ctx.plan ? 'border-brand-500 ring-1 ring-brand-500' : ''}>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-semibold">{p.name}</h3>
              {p.code === ctx.plan ? <Badge tone="brand">Actuel</Badge> : null}
            </div>
            <p className="text-2xl font-bold tabular-nums">
              {p.price_month_xof === 0 ? 'Gratuit' : formatMoney(p.price_month_xof, 'XOF')}
              {p.price_month_xof > 0 ? <span className="text-sm font-normal text-muted"> /mois</span> : null}
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-muted">
              <li>{p.max_quotes === null ? 'Devis illimités' : `${p.max_quotes} devis`}</li>
              <li>{p.max_clients === null ? 'Clients illimités' : `${p.max_clients} clients`}</li>
              <li>{p.max_members === null ? 'Membres illimités' : `${p.max_members} membre${p.max_members > 1 ? 's' : ''}`}</li>
              <li>{p.ai_credits_month === null ? 'Assistant IA illimité' : p.ai_credits_month === 0 ? 'Sans assistant IA' : `${p.ai_credits_month} requêtes IA / mois`}</li>
            </ul>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">
        Pour acheter une licence ou obtenir une facture, contactez-nous via l'onglet Support
        {SUPPORT_WHATSAPP ? (
          <>
            {' '}
            ou sur{' '}
            <a className="text-brand-700 underline dark:text-brand-300" href={`https://wa.me/${SUPPORT_WHATSAPP}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />WhatsApp
            </a>
          </>
        ) : null}
        .
      </p>
    </>
  );
}
