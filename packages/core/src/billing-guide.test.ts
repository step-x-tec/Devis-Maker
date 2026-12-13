import { describe, expect, it } from 'vitest';
import { billingGuide, type GuideInvoice } from './billing-guide';

const today = '2026-12-12';
const inv = (o: Partial<GuideInvoice> & { id: string }): GuideInvoice => ({ label: o.id, position: 1, total: 0, paid: 0, status: 'planned', due_on: null, ...o });
const sum = (b: { paid: number; toCollect: number; planned: number; unplanned: number }) => Math.round((b.paid + b.toCollect + b.planned + b.unplanned) * 100) / 100;

describe('billingGuide', () => {
  it('devis non accepté sans facture : on attend l’acceptation', () => {
    expect(billingGuide('sent', 1000, [], today).next.kind).toBe('accept');
  });
  it('devis accepté sans facture : prévoir le premier paiement, tout le devis reste à prévoir', () => {
    const g = billingGuide('accepted', 1000, [], today);
    expect(g.next).toEqual({ kind: 'plan', amount: 1000 });
    expect(g.current).toBe(0);
    expect(g.steps.map((s) => s.done)).toEqual([false, false, false]);
    expect(g.bar).toEqual({ paid: 0, toCollect: 0, planned: 0, unplanned: 1000 });
  });
  it('paiement prévu mais pas émis : étape « émettre », reste du devis encore à prévoir', () => {
    const g = billingGuide('accepted', 1000, [inv({ id: 'a', total: 300 })], today);
    expect(g.next).toMatchObject({ kind: 'issue', invoiceId: 'a', amount: 300 });
    expect(g.current).toBe(1);
    expect(g.steps.map((s) => s.done)).toEqual([false, false, false]);
    expect(sum(g.bar)).toBe(1000);
    expect(g.bar.unplanned).toBe(700);
  });
  it('tout le devis est prévu (acompte + solde) : première étape terminée', () => {
    const g = billingGuide('accepted', 1000, [inv({ id: 'a', total: 300, position: 1 }), inv({ id: 'b', total: 700, position: 2, mode: 'balance' } as never)], today);
    expect(g.steps[0]!.done).toBe(true);
    expect(g.next.kind).toBe('issue');
  });
  it('facture émise non payée : encaisser ; en retard : relancer d’abord, même si une autre est à émettre', () => {
    const emitted = inv({ id: 'a', status: 'issued', total: 300, due_on: '2027-01-01' });
    expect(billingGuide('accepted', 300, [emitted], today).next).toMatchObject({ kind: 'collect', amount: 300 });
    const late = inv({ id: 'a', status: 'issued', total: 300, paid: 100, due_on: '2026-12-01' });
    const g = billingGuide('accepted', 1000, [late, inv({ id: 'b', total: 700, position: 2 })], today);
    expect(g.next).toMatchObject({ kind: 'late', invoiceId: 'a', amount: 200 });
    expect(g.current).toBe(2);
  });
  it('payé mais il reste du devis non prévu : proposer d’ajouter un paiement', () => {
    const g = billingGuide('accepted', 1000, [inv({ id: 'a', status: 'issued', total: 300, paid: 300 })], today);
    expect(g.next).toMatchObject({ kind: 'plan_more', amount: 700 });
    expect(sum(g.bar)).toBe(1000);
  });
  it('tout facturé et encaissé : terminé, trois étapes cochées', () => {
    const g = billingGuide('accepted', 1000, [inv({ id: 'a', status: 'issued', total: 1000, paid: 1000 })], today);
    expect(g.next.kind).toBe('done');
    expect(g.current).toBe(3);
    expect(g.steps.map((s) => s.done)).toEqual([true, true, true]);
  });
  it('une facture annulée ne compte pas', () => {
    const g = billingGuide('accepted', 500, [inv({ id: 'a', status: 'void', total: 500 })], today);
    expect(g.next.kind).toBe('plan');
  });
});
