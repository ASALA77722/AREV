import {
  BarChart3,
  BookOpen,
  Bot,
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

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    labelKey: 'nav.home',
    items: [
      { to: '/', labelKey: 'nav.home', icon: LayoutDashboard, primary: true, end: true },
      { to: '/markets', labelKey: 'nav.markets', icon: BarChart3, primary: true },
      { to: '/coins', labelKey: 'nav.coins', icon: Compass },
      { to: '/news', labelKey: 'nav.news', icon: Newspaper, primary: true },
    ],
  },
  {
    id: 'signals',
    labelKey: 'nav.signals',
    items: [
      { to: '/radar', labelKey: 'nav.radar', icon: Radar },
      { to: '/intelligence', labelKey: 'nav.intelligence', icon: Brain },
      { to: '/whales', labelKey: 'nav.whales', icon: Waves },
      { to: '/explorer', labelKey: 'nav.explorer', icon: Blocks },
      { to: '/scam', labelKey: 'nav.scam', icon: ShieldAlert },
    ],
  },
  {
    id: 'tools',
    labelKey: 'nav.tools',
    items: [
      { to: '/charts', labelKey: 'nav.charts', icon: LineChart },
      { to: '/portfolio', labelKey: 'nav.portfolio', icon: Wallet, primary: true },
      { to: '/compare', labelKey: 'nav.compare', icon: ListFilter },
      { to: '/replay', labelKey: 'nav.replay', icon: History },
      { to: '/dna', labelKey: 'nav.dna', icon: Dna },
      { to: '/map', labelKey: 'nav.map', icon: Grid2X2 },
      { to: '/calendar', labelKey: 'nav.calendar', icon: CalendarClock },
    ],
  },
  {
    id: 'learn',
    labelKey: 'nav.explore',
    items: [
      { to: '/learn', labelKey: 'nav.learn', icon: BookOpen },
      { to: '/support', labelKey: 'nav.support', icon: LifeBuoy },
      { to: '/status', labelKey: 'footer.status', icon: ShieldCheck },
    ],
  },
  {
    id: 'account',
    labelKey: 'nav.account',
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

export { Bot };
