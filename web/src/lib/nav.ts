import {
  BarChart3,
  BookOpen,
  Brain,
  CalendarClock,
  Compass,
  Dna,
  Grid2X2,
  History,
  LayoutDashboard,
  LifeBuoy,
  LineChart,
  ListFilter,
  Newspaper,
  Radar,
  Settings,
  ShieldAlert,
  ShieldCheck,
  User,
  Wallet,
  Waves,
  Blocks,
  type LucideIcon,
} from 'lucide-react';
import type { MessageKey } from '@arev/shared';

export interface NavItem {
  to: string;
  labelKey: MessageKey;
  icon: LucideIcon;
  /** Rubrique mobile principale. */
  primary?: boolean;
  adminOnly?: boolean;
  /** Nécessite une connexion pour être pleinement utile. */
  auth?: boolean;
  end?: boolean;
}

export interface NavGroup {
  id: string;
  labelKey: MessageKey;
  items: NavItem[];
}

/**
 * Navigation par familles fonctionnelles. L'ordre suit le parcours réel :
 * comprendre le marché → l'analyser → vérifier sur la chaîne → apprendre et
 * gérer son compte. Aucune page n'a été retirée : chaque route existante a
 * trouvé une famille.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'discover',
    labelKey: 'nav.groupDiscover',
    items: [
      { to: '/', labelKey: 'nav.home', icon: LayoutDashboard, primary: true, end: true },
      { to: '/markets', labelKey: 'nav.markets', icon: BarChart3, primary: true },
      { to: '/coins', labelKey: 'nav.coins', icon: Compass },
      { to: '/news', labelKey: 'nav.news', icon: Newspaper, primary: true },
      { to: '/portfolio', labelKey: 'nav.portfolio', icon: Wallet, primary: true },
    ],
  },
  {
    id: 'analysis',
    labelKey: 'nav.groupAnalysis',
    items: [
      { to: '/radar', labelKey: 'nav.radar', icon: Radar },
      { to: '/intelligence', labelKey: 'nav.intelligence', icon: Brain },
      { to: '/charts', labelKey: 'nav.charts', icon: LineChart },
      { to: '/compare', labelKey: 'nav.compare', icon: ListFilter },
      { to: '/map', labelKey: 'nav.map', icon: Grid2X2 },
    ],
  },
  {
    id: 'chain',
    labelKey: 'nav.groupChain',
    items: [
      { to: '/explorer', labelKey: 'nav.explorer', icon: Blocks },
      { to: '/whales', labelKey: 'nav.whales', icon: Waves },
      { to: '/dna', labelKey: 'nav.dna', icon: Dna },
      { to: '/scam', labelKey: 'nav.scam', icon: ShieldAlert },
    ],
  },
  {
    id: 'learn',
    labelKey: 'nav.groupLearn',
    items: [
      { to: '/replay', labelKey: 'nav.replay', icon: History },
      { to: '/calendar', labelKey: 'nav.calendar', icon: CalendarClock },
      { to: '/learn', labelKey: 'nav.learn', icon: BookOpen },
      { to: '/support', labelKey: 'nav.support', icon: LifeBuoy },
      { to: '/status', labelKey: 'footer.status', icon: ShieldCheck },
    ],
  },
  {
    id: 'account',
    labelKey: 'nav.groupAccount',
    items: [
      { to: '/profile', labelKey: 'nav.profile', icon: User, auth: true },
      { to: '/settings', labelKey: 'nav.settings', icon: Settings },
      { to: '/admin', labelKey: 'nav.admin', icon: ShieldCheck, adminOnly: true },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Cinq rubriques de la barre inférieure mobile. */
export const MOBILE_PRIMARY: { to: string; labelKey: MessageKey; icon: LucideIcon }[] = [
  { to: '/', labelKey: 'nav.home', icon: LayoutDashboard },
  { to: '/markets', labelKey: 'nav.markets', icon: BarChart3 },
  { to: '/news', labelKey: 'nav.news', icon: Newspaper },
  { to: '/portfolio', labelKey: 'nav.portfolio', icon: Wallet },
  { to: '__menu', labelKey: 'nav.menu', icon: Grid2X2 },
];
