import { describe, expect, it } from 'vitest';
import { buildPrintDoc, isSafeLogo, normalizeAccent, readableOn, resolvePrintTemplate, tint, PRINT_TEMPLATES, type PrintProfileInput, type PrintSource } from './model';
import { samplePrintDoc } from './sample';

const profile: PrintProfileInput = {
  legal_name: ' Alice BTP SARL ',
  tagline: '',
  address: 'Lomé',
  phone: null,
  email: null,
  website: null,
  tax_id: 'NIF 1',
  registration_no: null,
  payment_info: 'Mobile Money 90 00 00 00',
  footer_text: null,
  logo: null,
  accent: '#0F766E',
  template: 'moderne',
  show_signature: true,
  show_amount_words: true,
  show_breakdown: false,
};
const src: PrintSource = {
  lang: 'fr',
  tenantName: 'Alice',
  profile,
  client: null,
  quote: { number: 'D-1', title: 'Mur', status: 'accepted', issued_on: '2026-01-01', valid_until: null, currency: 'XOF', notes: 'Acompte 40 %', subtotal: '1000.00', discount_pct: '0', discount_amount: '0', tva_rate: '18', tax_amount: '180.00', total: '1180.00' },
  items: [{ id: 'a', label: 'Dalle', unit: 'm2', qty: '2.5', unit_price: '400.00', breakdown: null }],
  translation: null,
};

describe('couleurs', () => {
  it('normalizeAccent : #rrggbb sûr, sinon défaut', () => {
    expect(normalizeAccent('#0F766E')).toBe('#0f766e');
    expect(normalizeAccent('red')).toBe('#1e3a8a');
    expect(normalizeAccent('#12345')).toBe('#1e3a8a');
    expect(normalizeAccent('#123456; background:url(x)')).toBe('#1e3a8a');
    expect(normalizeAccent(null)).toBe('#1e3a8a');
  });
  it('readableOn : texte blanc sur fond sombre, sombre sur fond clair', () => {
    expect(readableOn('#1e3a8a')).toBe('#ffffff');
    expect(readableOn('#000000')).toBe('#ffffff');
    expect(readableOn('#fde047')).toBe('#0f172a'); // jaune
    expect(readableOn('#ffffff')).toBe('#0f172a');
  });
  it('tint : éclaircit vers le blanc', () => {
    expect(tint('#000000', 0)).toBe('rgb(255 255 255)');
    expect(tint('#000000', 1)).toBe('rgb(0 0 0)');
    expect(tint('#ff0000', 0.1)).toBe('rgb(255 230 230)');
  });
});

describe('logo', () => {
  it('accepte PNG/JPEG/WebP en data-URL, refuse le reste', () => {
    expect(isSafeLogo('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeLogo('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
    expect(isSafeLogo('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeLogo('https://x.com/a.png')).toBe(false);
    expect(isSafeLogo('data:image/png;base64,AAA" onerror="x')).toBe(false);
    expect(isSafeLogo(null)).toBe(false);
    expect(isSafeLogo('data:image/png;base64,' + 'A'.repeat(262_144))).toBe(false);
  });
});

describe('modèles', () => {
  it('resolvePrintTemplate : inconnu → classique', () => {
    expect(resolvePrintTemplate('moderne')).toBe('moderne');
    expect(resolvePrintTemplate('disparu')).toBe('classique');
    expect(resolvePrintTemplate(undefined)).toBe('classique');
    expect(PRINT_TEMPLATES.map((t) => t.id)).toEqual(['classique', 'moderne', 'minimal', 'elegant', 'compact', 'bordereau', 'cadres', 'bandes']);
    // chaque identifiant respecte la contrainte SQL de company_profiles.template (0008)
    expect(PRINT_TEMPLATES.every((t) => /^[a-z]{3,20}$/.test(t.id))).toBe(true);
  });
});

describe('buildPrintDoc', () => {
  it('reprend le profil, nettoie les vides et applique les options', () => {
    const d = buildPrintDoc(src);
    expect(d.company).toMatchObject({ name: 'Alice BTP SARL', tagline: null, address: 'Lomé', taxId: 'NIF 1', logo: null });
    expect(d.options).toMatchObject({ template: 'moderne', accent: '#0f766e', onAccent: '#ffffff', showSignature: true, showWords: true, showBreakdown: false });
  });
  it('sans profil : nom de l’entreprise, valeurs par défaut', () => {
    const d = buildPrintDoc({ ...src, profile: null });
    expect(d.company.name).toBe('Alice');
    expect(d.options).toMatchObject({ template: 'classique', accent: '#1e3a8a', showSignature: true, showWords: true, showBreakdown: false });
  });
  it('totaux de ligne en centimes, totaux du devis repris tels quels de la base, montant en lettres', () => {
    const d = buildPrintDoc(src);
    expect(d.lines[0]).toMatchObject({ n: 1, qty: 2.5, unitPrice: 400, total: 1000 });
    expect(d.totals).toMatchObject({ subtotal: 1000, tax: 180, total: 1180 });
    expect(d.amountWords).toBe('Mille cent quatre-vingts francs CFA');
  });
  it('les remplacements ponctuels priment sur le profil', () => {
    const d = buildPrintDoc({ ...src, override: { template: 'compact', signature: false, words: false, breakdown: true } });
    expect(d.options).toMatchObject({ template: 'compact', showSignature: false, showWords: false, showBreakdown: true });
  });
  it('un logo invalide est ignoré (jamais injecté dans la page)', () => {
    const d = buildPrintDoc({ ...src, profile: { ...profile, logo: 'javascript:alert(1)' } });
    expect(d.company.logo).toBeNull();
  });
  it('traduction anglaise : désignations, titre, conditions et unités ; montants inchangés', () => {
    const d = buildPrintDoc({
      ...src,
      lang: 'en',
      translation: { title: 'Wall', notes: '40% deposit', items: [{ id: 'a', label: 'Slab', unit: 'm2' }] } as never,
    });
    expect(d.lines[0]).toMatchObject({ label: 'Slab', total: 1000 });
    expect(d.quote).toMatchObject({ title: 'Wall', notes: '40% deposit' });
    expect(d.totals.total).toBe(1180);
    expect(d.amountWords).toBe('One thousand one hundred and eighty CFA francs');
  });
  it('sous-détail : composants et totaux calculés', () => {
    const bd = { v: 1, fg_pct: 10, margin_pct: 15, components: [{ kind: 'material', label: 'Ciment', unit: 'sac', qty: 2, cost: 5000 }] };
    const d = buildPrintDoc({ ...src, items: [{ id: 'a', label: 'Dalle', unit: 'm2', qty: 1, unit_price: 12650, breakdown: bd }] });
    expect(d.lines[0]!.breakdown).toMatchObject({ direct: 10000, overhead: 1000, margin: 1650, unitPrice: 12650 });
    expect(d.lines[0]!.breakdown!.components[0]).toMatchObject({ amount: 10000 });
  });
  it('sous-détail invalide : ignoré', () => {
    const d = buildPrintDoc({ ...src, items: [{ id: 'a', label: 'x', unit: 'u', qty: 1, unit_price: 1, breakdown: { v: 9 } }] });
    expect(d.lines[0]!.breakdown).toBeNull();
  });
});

describe('samplePrintDoc', () => {
  it('totaux cohérents avec les lignes, dans les deux langues', () => {
    for (const lang of ['fr', 'en'] as const) {
      const d = samplePrintDoc(null, 'Entreprise', lang);
      const sub = d.lines.reduce((s, l) => s + l.total, 0);
      expect(d.totals.subtotal).toBe(sub);
      expect(d.totals.total).toBe(d.totals.subtotal - d.totals.discount + d.totals.tax);
      expect(d.amountWords.length).toBeGreaterThan(5);
      expect(d.lines.some((l) => l.breakdown)).toBe(true);
    }
  });
});

import { companyProfileSchema } from './schema';
describe('companyProfileSchema', () => {
  const base = { template: 'moderne', show_signature: true, show_amount_words: true, show_breakdown: false, accent: '#0F766E' };
  it('normalise : vides → null, couleur en minuscules, e-mail en minuscules', () => {
    const r = companyProfileSchema.parse({ ...base, legal_name: '  ', email: ' Contact@Exemple.COM ', phone: ' +228 90 ' });
    expect(r).toMatchObject({ legal_name: null, email: 'contact@exemple.com', phone: '+228 90', accent: '#0f766e', logo: null });
  });
  it('refuse les valeurs invalides, en français', () => {
    const msg = (v: object) => {
      const r = companyProfileSchema.safeParse({ ...base, ...v });
      return r.success ? null : r.error.issues[0]?.message;
    };
    expect(msg({ email: 'pas-un-email' })).toBe('E-mail invalide');
    expect(msg({ accent: 'bleu' })).toBe('Couleur invalide');
    expect(msg({ tagline: 'x'.repeat(161) })).toBe('Au plus 160 caractères');
    expect(msg({ logo: 'data:image/svg+xml;base64,PHN2Zz4=' })).toBe('Logo invalide (PNG, JPEG ou WebP)');
    expect(msg({ template: 'inconnu' })).toBe('Modèle inconnu');
    expect(msg({ logo: 'data:image/png;base64,iVBORw0KGgo=' })).toBeNull();
  });
});

describe('main d\'œuvre isolée à l\'impression', () => {
  it('les articles passent avant la main d\'œuvre, avec leurs sous-totaux ; une main d\'œuvre en % porte sur les articles', async () => {
    const { samplePrintDoc } = await import('./sample');
    const doc = samplePrintDoc(null, 'Test', 'fr', 'XOF');
    expect(doc.lines.map((l) => l.kind)).toEqual(['article', 'article', 'article', 'article', 'article', 'labor', 'labor']);
    expect(doc.lines.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const articles = doc.lines.filter((l) => l.kind === 'article').reduce((a, l) => a + l.total, 0);
    const pctLine = doc.lines.find((l) => l.pct != null)!;
    expect(pctLine.total).toBe(Math.round(articles * 0.2));
    expect(doc.sections.hasLabor).toBe(true);
    expect(doc.sections.articles).toBe(articles);
    expect(doc.sections.articles + doc.sections.labor).toBe(doc.totals.subtotal);
  });
  it('sans main d\'œuvre : pas de section à part', async () => {
    const { buildPrintDoc } = await import('./model');
    const { samplePrintDoc } = await import('./sample');
    const base = samplePrintDoc(null, 'Test', 'fr', 'XOF');
    const doc = buildPrintDoc({
      lang: 'fr', tenantName: 'T', profile: null, client: null, translation: null,
      quote: { ...base.quote, issued_on: null, valid_until: null, subtotal: 100, discount_pct: 0, discount_amount: 0, tva_rate: 0, tax_amount: 0, total: 100 },
      items: [{ id: 'a', label: 'A', unit: 'u', qty: 1, unit_price: 100, breakdown: null }],
    });
    expect(doc.sections).toEqual({ hasLabor: false, articles: 100, labor: 0 });
  });
});

describe('lots', () => {
  const items = [
    { id: 'a', label: 'Fouilles', unit: 'm3', qty: '10', unit_price: '1000', breakdown: null, position: 1, section_id: 'l1' },
    { id: 'b', label: 'Béton', unit: 'm3', qty: '2', unit_price: '50000', breakdown: null, position: 2, section_id: 'l2' },
    { id: 'c', label: 'Divers', unit: 'u', qty: '1', unit_price: '500', breakdown: null, position: 3, section_id: null },
    { id: 'm', label: 'Main d’œuvre', unit: '%', qty: '1', unit_price: '0', breakdown: null, position: 4, kind: 'labor' as const, pct: '10', section_id: 'l1' },
  ];
  const sections = [{ id: 'l2', title: ' Fondations ', position: 2 }, { id: 'l1', title: 'Terrassements', position: 1 }];
  const withLots = (numbering: string) => buildPrintDoc({ ...src, quote: { ...src.quote, numbering }, items, sections });

  it('sans lot : pas de groupes, numérotation continue, comportement inchangé', () => {
    const d = buildPrintDoc({ ...src, items: items.map(({ section_id: _s, ...i }) => i) });
    expect(d.groups).toBeNull();
    expect(d.lines.map((l) => l.no)).toEqual(['1', '2', '3', '4']);
    expect(d.lines.map((l) => l.label)).toEqual(['Fouilles', 'Béton', 'Divers', 'Main d’œuvre']);
  });

  it('avec lots : groupes dans l’ordre, titres nettoyés, lignes sans lot à la fin, sous-totaux', () => {
    const d = withLots('lot');
    expect(d.groups!.map((g) => g.title)).toEqual(['Terrassements', 'Fondations', null]);
    expect(d.groups!.map((g) => g.code)).toEqual(['1', '2', '']);
    expect(d.groups![0]!.lines.map((l) => [l.label, l.no])).toEqual([['Fouilles', '1.1'], ['Main d’œuvre', '1.2']]);
    // la main d'œuvre de 10 % porte sur TOUS les articles (10 000 + 100 000 + 500 = 110 500)
    expect(d.groups!.map((g) => g.subtotal)).toEqual([10000 + 11050, 100000, 500]);
    expect(d.lines.map((l) => l.n)).toEqual([1, 2, 3, 4]);
    expect(d.lines.map((l) => l.label)).toEqual(['Fouilles', 'Main d’œuvre', 'Béton', 'Divers']);
  });

  it('la somme des sous-totaux de lot égale celle des deux sections', () => {
    const d = withLots('roman');
    const sum = d.groups!.reduce((s, g) => s + g.subtotal, 0);
    expect(Math.round(sum * 100)).toBe(Math.round((d.sections.articles + d.sections.labor) * 100));
    expect(d.groups!.map((g) => g.code)).toEqual(['I', 'II', '']);
  });

  it('style inconnu ou absent : numérotation continue', () => {
    expect(withLots('???').numbering).toBe('flat');
    expect(buildPrintDoc({ ...src, items, sections }).numbering).toBe('flat');
  });

  it('l’aperçu d’exemple avec lots est cohérent', () => {
    const d = samplePrintDoc(null, 'Alice', 'fr', 'XOF', true);
    expect(d.groups).toHaveLength(2);
    expect(d.numbering).toBe('lot');
    expect(Math.round(d.groups!.reduce((s, g) => s + g.subtotal, 0) * 100)).toBe(Math.round(d.totals.subtotal * 100));
  });
});
