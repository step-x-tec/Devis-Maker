import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { PICTO_ART, type PictoName } from './picto-art';

export type { PictoName };

/** Pictogramme BTP en couleur (voir `picto-art.tsx`). Décoratif : le texte voisin reste le nom accessible. */
export function Picto({ name, className }: { name: PictoName; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden focusable="false" className={className}>
      {PICTO_ART[name]}
    </svg>
  );
}

/**
 * Icône lucide → pictogramme. Clé = nom canonique de l'icône (`displayName` : « ChartColumn » et non l'alias « BarChart3 »).
 * Une icône absente de la liste reste dessinée au trait : rien ne casse, elle est seulement moins colorée.
 */
const BY_ICON: Record<string, PictoName> = {
  LayoutDashboard: 'dashboard',
  FileText: 'quote',
  FilePlusCorner: 'quote',
  HardHat: 'site',
  Receipt: 'invoice',
  FileCheckCorner: 'invoice',
  ChartColumn: 'report',
  TrendingUp: 'report',
  LayoutTemplate: 'template',
  Users: 'clients',
  User: 'client',
  UserPlus: 'client',
  BookOpen: 'catalogue',
  Package: 'catalogue',
  Boxes: 'catalogue',
  LifeBuoy: 'support',
  KeyRound: 'plan',
  Settings: 'settings',
  SlidersHorizontal: 'settings',
  Ellipsis: 'more',
  Banknote: 'money',
  Wallet: 'coins',
  PiggyBank: 'coins',
  HandCoins: 'coins',
  CircleDollarSign: 'coins',
  TriangleAlert: 'alert',
  OctagonAlert: 'alert',
  ShieldAlert: 'alert',
  Printer: 'print',
  Send: 'send',
  CalendarClock: 'calendar',
  CalendarDays: 'calendar',
  CircleCheck: 'check',
  BadgeCheck: 'check',
  CheckCheck: 'check',
  SquareCheckBig: 'check',
  Pencil: 'edit',
  PencilRuler: 'edit',
  FilePen: 'edit',
  Trash2: 'trash',
  Eraser: 'trash',
  Copy: 'copy',
  Download: 'download',
  FileDown: 'download',
  Upload: 'upload',
  FileUp: 'upload',
  CloudUpload: 'upload',
  Ruler: 'ruler',
  ImagePlus: 'camera',
  NotebookPen: 'notebook',
  StickyNote: 'notebook',
  ClipboardList: 'notebook',
  ListChecks: 'notebook',
  Hammer: 'tools',
  Wrench: 'tools',
  Hourglass: 'hourglass',
  Search: 'search',
  Languages: 'globe',
  Tags: 'tag',
  Tag: 'tag',
  Lock: 'lock',
  Link2: 'link',
  Mail: 'mail',
  MailCheck: 'mail',
  Inbox: 'mail',
  MessageCircle: 'chat',
  MessageSquarePlus: 'chat',
  Share2: 'chat',
  Flag: 'flag',
  Calculator: 'calculator',
  Percent: 'calculator',
  Layers: 'layers',
  FileDiff: 'diff',
  Scale: 'diff',
  Building2: 'building',
  Clock: 'clock',
};

/** Pictogramme qui correspond à une icône lucide (null = pas de correspondance). */
export function pictoOf(icon: LucideIcon): PictoName | null {
  return BY_ICON[(icon as { displayName?: string }).displayName ?? ''] ?? null;
}

/**
 * Icône « du moment » : le pictogramme en couleur si l'icône en a un, sinon l'icône au trait. Se pose là où l'icône est une
 * illustration (plaques, ruban, onglets en tuiles) ; dans un bouton de texte, l'icône au trait reste de mise.
 */
export function Glyph({ icon, className }: { icon: LucideIcon; className?: string }) {
  const name = pictoOf(icon);
  if (name) return <Picto name={name} className={className} />;
  const Icon = icon;
  return <Icon className={className} aria-hidden />;
}
