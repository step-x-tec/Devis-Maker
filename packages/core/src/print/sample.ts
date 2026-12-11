import { buildPrintDoc, type PrintDoc, type PrintProfileInput } from './model';
import type { DocLang } from '../translation/labels';
import { computeLineAmounts } from '../totals';

/**
 * Devis d'EXEMPLE pour l'aperçu des modèles (réglages d'impression) : coordonnées et logo viennent du profil réel
 * de l'entreprise, le reste est fictif, jamais enregistré et marqué « exemple ». Les totaux sont cohérents avec les lignes.
 */
export function samplePrintDoc(profile: PrintProfileInput | null, tenantName: string, lang: DocLang = 'fr', currency = 'XOF', lots = false): PrintDoc {
  const fr = lang === 'fr';
  const items = [
    { id: 's1', label: fr ? 'Terrassement et fouilles en rigole' : 'Earthworks and trench excavation', unit: 'm3', qty: 18, unit_price: 6500, breakdown: null },
    { id: 's2', label: fr ? 'Semelles filantes en béton armé' : 'Reinforced concrete strip footings', unit: 'm3', qty: 6, unit_price: 98000, breakdown: null },
    {
      id: 's3',
      label: fr ? 'Maçonnerie d’agglos de 15, enduite deux faces' : '15 cm block masonry, rendered both sides',
      unit: 'm2',
      qty: 55,
      unit_price: 8887,
      breakdown: {
        v: 1,
        fg_pct: 10,
        margin_pct: 15,
        components: [
          { kind: 'material', label: fr ? 'Agglos de 15' : '15 cm blocks', unit: 'u', qty: 12, cost: 250 },
          { kind: 'material', label: fr ? 'Ciment' : 'Cement', unit: 'sac', qty: 0.3, cost: 5500 },
          { kind: 'labor', label: fr ? 'Maçon' : 'Mason', unit: 'j', qty: 0.25, cost: 7500 },
          { kind: 'equipment', label: fr ? 'Bétonnière' : 'Concrete mixer', unit: 'j', qty: 0.05, cost: 10000 },
        ],
      },
    },
    { id: 's4', label: fr ? 'Portail métallique 3 m, peinture antirouille' : 'Steel gate 3 m, anti-rust paint', unit: 'u', qty: 1, unit_price: 185000, breakdown: null },
    { id: 's5', label: fr ? 'Peinture acrylique deux couches' : 'Acrylic paint, two coats', unit: 'm2', qty: 108, unit_price: 1800, breakdown: null },
    // Main d'œuvre isolée : une ligne en % des articles et une ligne à montant fixe
    { id: 's6', label: fr ? 'Main d’œuvre de pose et finitions' : 'Installation and finishing labour', unit: '%', qty: 1, unit_price: 0, kind: 'labor' as const, pct: 20, breakdown: null },
    { id: 's7', label: fr ? 'Chef de chantier' : 'Site supervisor', unit: fr ? 'jour' : 'day', qty: 4, unit_price: 25000, kind: 'labor' as const, pct: null, breakdown: null },
  ];
  // Aperçu « avec lots » : gros œuvre (s1-s3) et finitions (s4-s7), numérotés 1, 1.1, 1.2…
  const sections = lots ? [{ id: 'l1', title: fr ? 'Gros œuvre' : 'Structural works', position: 1 }, { id: 'l2', title: fr ? 'Finitions et main d’œuvre' : 'Finishing and labour', position: 2 }] : [];
  const lotOf = (id: string) => (id <= 's3' ? 'l1' : 'l2');
  const lotItems = items.map((i) => ({ ...i, section_id: lots ? lotOf(i.id) : null }));
  const subtotal = Math.round(computeLineAmounts(items.map((i) => ({ qty: i.qty, unit_price: i.unit_price, kind: 'kind' in i ? i.kind : undefined, pct: 'pct' in i ? i.pct : null }))).amounts.reduce((a, b) => a + b, 0));
  const discount = Math.round(subtotal * 0.05);
  const tax = Math.round((subtotal - discount) * 0.18);
  return buildPrintDoc({
    lang,
    tenantName,
    profile,
    client: { name: fr ? 'M. Kodjo Mensah' : 'Mr Kodjo Mensah', address: fr ? 'Quartier Adidogomé, Lomé' : 'Adidogomé district, Lomé', phone: '+228 90 00 00 00', email: 'client@exemple.com', tax_id: null },
    quote: {
      number: fr ? 'DEV-EXEMPLE' : 'QUO-EXAMPLE',
      title: fr ? 'Mur de clôture et portail (exemple)' : 'Boundary wall and gate (example)',
      status: 'draft',
      numbering: lots ? 'lot' : 'flat',
      issued_on: '2026-01-15',
      valid_until: '2026-02-15',
      currency,
      notes: fr
        ? 'Acompte de 40 % à la commande, solde à la réception des travaux.\nLes matériaux sont fournis par l’entreprise. Délai : 3 semaines après acompte.'
        : '40% deposit on order, balance on completion.\nMaterials supplied by the contractor. Lead time: 3 weeks after deposit.',
      subtotal,
      discount_pct: 5,
      discount_amount: discount,
      tva_rate: 18,
      tax_amount: tax,
      total: subtotal - discount + tax,
    },
    items: lotItems,
    sections,
    translation: null,
  });
}
