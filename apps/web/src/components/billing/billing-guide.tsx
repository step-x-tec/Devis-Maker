import { AlertTriangle, ArrowRight, Check, CheckCircle2, CircleHelp } from 'lucide-react';
import { buttonClass, cn } from '@devispro/ui';
import { formatMoney, type BillingGuide, type NextKind } from '@devispro/core';
import { Amount } from '../amount';

const STEPS = [
  { id: 'plan', title: 'Prévoir les paiements', hint: 'Acompte, situations de travaux, solde' },
  { id: 'issue', title: 'Émettre la facture', hint: 'Elle reçoit un numéro et ne change plus' },
  { id: 'collect', title: 'Noter les encaissements', hint: 'Espèces, Mobile Money, virement, chèque' },
] as const;

function nextCopy(kind: NextKind, label: string | undefined, amount: string | undefined): { title: string; text: string; cta?: string; target?: 'form' | 'invoice' } {
  switch (kind) {
    case 'accept':
      return { title: 'Le devis doit d’abord être accepté', text: 'Passez le devis à « Accepté » : il pourra ensuite être facturé.' };
    case 'plan':
      return { title: 'Prévoyez le premier paiement', text: `Choisissez ce que le client paie en premier, souvent un acompte à la commande. Il reste ${amount} TTC à prévoir.`, cta: 'Prévoir un paiement', target: 'form' };
    case 'late':
      return { title: `« ${label} » est en retard : ${amount} à récupérer`, text: 'Relancez le client, puis notez le paiement dès qu’il arrive.', cta: 'Voir la facture', target: 'invoice' };
    case 'issue':
      return { title: `Émettez « ${label} » (${amount})`, text: 'Tant qu’elle n’est pas émise, cette facture n’a pas de numéro et vous pouvez la modifier. Émettez-la quand vous êtes prêt à la remettre au client.', cta: 'Voir la facture', target: 'invoice' };
    case 'collect':
      return { title: `Le client doit ${amount} sur « ${label} »`, text: 'Quand il paie, cliquez sur « Encaisser » et indiquez le moyen de paiement.', cta: 'Voir la facture', target: 'invoice' };
    case 'plan_more':
      return { title: `Il reste ${amount} du devis à prévoir`, text: 'Ajoutez le paiement suivant : une situation de travaux ou le solde.', cta: 'Prévoir un paiement', target: 'form' };
    case 'done':
      return { title: 'Tout est facturé et encaissé', text: 'Ce devis est entièrement payé.' };
  }
}

const LEGEND: { key: keyof BillingGuide['bar']; label: string; hint: string; swatch: string }[] = [
  { key: 'paid', label: 'Encaissé', hint: 'Argent reçu', swatch: 'bg-emerald-600' },
  { key: 'toCollect', label: 'À encaisser', hint: 'Facture émise, pas encore payée', swatch: 'bg-brand-600' },
  { key: 'planned', label: 'À émettre', hint: 'Paiement prévu, pas encore une facture', swatch: 'bg-[repeating-linear-gradient(-45deg,#8fa0b6_0_4px,#dbe3ed_4px_8px)]' },
  { key: 'unplanned', label: 'Pas encore prévu', hint: 'Reste du devis', swatch: 'bg-sunken ring-1 ring-inset ring-line' },
];

/** Où en est la facturation de ce devis, et que faire ensuite : trois étapes, une action, une barre qui répartit le devis. */
export function BillingGuideCard({ guide, currency, quoteTotal, amendmentCount = 0, hasInvoices }: { guide: BillingGuide; currency: string; quoteTotal: number; amendmentCount?: number; hasInvoices: boolean }) {
  const { next } = guide;
  const copy = nextCopy(next.kind, next.invoiceLabel, next.amount === undefined ? undefined : formatMoney(next.amount, currency));
  const tone = next.kind === 'late' ? 'danger' : next.kind === 'done' ? 'success' : 'brand';
  const total = Math.max(quoteTotal, 0.01);

  return (
    <div className="mb-5 space-y-4">
      <ol className="grid gap-2 sm:grid-cols-3" aria-label="Étapes de la facturation">
        {STEPS.map((s, i) => {
          const done = guide.steps[i]!.done;
          const current = guide.current === i;
          return (
            <li
              key={s.id}
              aria-current={current ? 'step' : undefined}
              className={cn('flex items-center gap-3 rounded-xl border p-3 sm:items-start', current ? 'border-brand-600 bg-brand-600/[0.06]' : 'border-line bg-surface', done && !current && 'opacity-80')}
            >
              <span aria-hidden className={cn('grid size-7 shrink-0 place-items-center rounded-md text-sm font-bold', done ? 'bg-emerald-600 text-white' : current ? 'bg-brand-600 text-white' : 'bg-sunken text-muted')}>
                {done ? <Check className="size-4" /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold leading-tight">
                  {s.title}
                  {done ? <span className="sr-only"> (terminé)</span> : null}
                </span>
                <span className="mt-0.5 hidden text-xs text-muted sm:block">{s.hint}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <section
        aria-label="Prochaine étape"
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-l-4 p-4',
          tone === 'danger' && 'border-red-600/40 border-l-red-600 bg-red-500/[0.07]',
          tone === 'success' && 'border-emerald-600/40 border-l-emerald-600 bg-emerald-500/[0.07]',
          tone === 'brand' && 'border-line border-l-brand-600 bg-surface',
        )}
      >
        <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
          {tone === 'danger' ? <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" aria-hidden /> : tone === 'success' ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden /> : null}
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">{next.kind === 'done' ? 'Terminé' : 'Prochaine étape'}</p>
            <p className="font-semibold leading-snug">{copy.title}</p>
            <p className="mt-0.5 text-sm text-muted">{copy.text}</p>
          </div>
        </div>
        {copy.cta ? (
          <a href={copy.target === 'form' ? '#nouveau-paiement' : `#facture-${next.invoiceId}`} className={buttonClass(next.kind === 'late' ? 'danger' : 'primary', 'md')}>
            {copy.cta} <ArrowRight className="size-4" aria-hidden />
          </a>
        ) : null}
      </section>

      <section aria-label="Répartition du devis" className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold">Où en est le devis</h2>
          <p className="text-sm text-muted">
            {amendmentCount > 0 ? `Marché TTC (devis + ${amendmentCount} avenant${amendmentCount > 1 ? 's' : ''})` : 'Devis TTC'} <Amount value={quoteTotal} currency={currency} className="font-semibold text-ink" />
          </p>
        </div>
        <div role="img" aria-label={LEGEND.map((l) => `${l.label} : ${formatMoney(guide.bar[l.key], currency)}`).join(', ')} className="mt-3 flex h-3 overflow-hidden rounded-sm bg-sunken ring-1 ring-inset ring-ink/5">
          {LEGEND.map((l) => (guide.bar[l.key] > 0 ? <div key={l.key} className={l.swatch} style={{ width: `${(guide.bar[l.key] / total) * 100}%` }} /> : null))}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 lg:grid-cols-4">
          {LEGEND.map((l) => (
            <div key={l.key} className="min-w-0">
              <dt className="flex items-center gap-1.5 text-xs text-muted">
                <span aria-hidden className={cn('size-2.5 shrink-0 rounded-[2px]', l.swatch)} />
                {l.label}
              </dt>
              <dd className="mt-0.5 text-sm font-semibold">
                <Amount value={guide.bar[l.key]} currency={currency} />
              </dd>
              <dd className="text-xs text-muted">{l.hint}</dd>
            </div>
          ))}
        </dl>
      </section>

      <details open={!hasInvoices} className="group rounded-xl border border-line bg-surface p-4 text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">
          <CircleHelp className="size-4 text-brand-600" aria-hidden /> Comment ça marche ?
        </summary>
        <div className="mt-3 space-y-2 text-muted">
          <p>
            Un devis accepté se facture en plusieurs fois. <strong className="text-ink">Prévoyez</strong> chaque paiement : un <strong className="text-ink">acompte</strong> à la commande, des <strong className="text-ink">situations de travaux</strong> pendant le chantier (le client paie ce qui est fait), puis le <strong className="text-ink">solde</strong>.
          </p>
          <p>
            Un paiement prévu n’est pas encore une facture : il n’a pas de numéro et vous pouvez le modifier ou le supprimer. Quand vous l’<strong className="text-ink">émettez</strong>, il devient une facture numérotée, à imprimer et à remettre au client. Une facture émise ne se modifie plus : on peut seulement l’annuler (si rien n’a été payé).
          </p>
          <p>
            Quand le client paie, <strong className="text-ink">notez l’encaissement</strong> : la facture passe à « Payée » quand elle est soldée. Le total des paiements prévus ne peut jamais dépasser le devis.
          </p>
        </div>
      </details>
    </div>
  );
}
