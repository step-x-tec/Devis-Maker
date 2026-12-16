import { BarChart3, BookOpen, FileText, HardHat, KeyRound, LayoutDashboard, LayoutTemplate, LifeBuoy, Receipt, Settings, Users, type LucideIcon } from 'lucide-react';

export type NavTone = 'brand' | 'sky' | 'amber' | 'emerald' | 'violet' | 'teal' | 'indigo' | 'cyan' | 'slate';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Couleur de la plaque de l'icône. */
  tone: NavTone;
  /** Téléphone : onglet de la barre du bas (les autres sont dans « Plus »). */
  primary: boolean;
  /** Regroupement dans la barre latérale (ordinateur). */
  group: 'work' | 'library' | 'account';
}

export const NAV_GROUP_LABEL = { work: 'Travail', library: 'Bibliothèque', account: 'Compte' } as const;

/** Ordre de la barre latérale (ordinateur). Sur téléphone : 4 onglets fréquents + « Plus » (pouce, 5 cibles de 44 px et plus). */
export const NAV: readonly NavItem[] = [
  { href: '/dashboard', label: 'Accueil', icon: LayoutDashboard, tone: 'brand', primary: true, group: 'work' },
  { href: '/devis', label: 'Devis', icon: FileText, tone: 'sky', primary: true, group: 'work' },
  { href: '/chantiers', label: 'Chantiers', icon: HardHat, tone: 'amber', primary: true, group: 'work' },
  { href: '/factures', label: 'Factures', icon: Receipt, tone: 'emerald', primary: true, group: 'work' },
  { href: '/rapports', label: 'Rapports', icon: BarChart3, tone: 'violet', primary: false, group: 'work' },
  { href: '/modeles', label: 'Modèles', icon: LayoutTemplate, tone: 'teal', primary: false, group: 'library' },
  { href: '/clients', label: 'Clients', icon: Users, tone: 'indigo', primary: false, group: 'library' },
  { href: '/catalogue', label: 'Articles', icon: BookOpen, tone: 'cyan', primary: false, group: 'library' },
  { href: '/support', label: 'Support', icon: LifeBuoy, tone: 'slate', primary: false, group: 'account' },
  { href: '/licence', label: 'Plan', icon: KeyRound, tone: 'violet', primary: false, group: 'account' },
  { href: '/reglages', label: 'Réglages', icon: Settings, tone: 'slate', primary: false, group: 'account' },
];

export const PLAN_LABEL: Record<string, string> = { free: 'Gratuit', starter: 'Starter', pro: 'Pro', enterprise: 'Entreprise' };

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/');
