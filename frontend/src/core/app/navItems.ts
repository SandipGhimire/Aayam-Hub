import {
  ArrowLeftRight,
  House,
  Info,
  KeyRound,
  ChartNoAxesColumn,
  Landmark,
  LayoutDashboard,
  ReceiptText,
  Repeat,
  Server,
  Users,
  Layers,
  Settings,
  Wallet,
  type LucideIcon,
} from "@lucide/vue";
import type { RouteRecordNameGeneric } from "vue-router";

export interface NavItem {
  /** Route name. */
  name: string;
  label: string;
  icon: LucideIcon;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
  /** The bottom bar has these pages too, so the drawer on phones leaves them out. */
  isInBottomBar?: boolean;
}

const home: NavItem = { name: "home", label: "Home", icon: House };
const codes: NavItem = { name: "authenticator", label: "Codes", icon: KeyRound };
const money: NavItem = { name: "money", label: "Money", icon: Wallet };
const servers: NavItem = { name: "servers", label: "Servers", icon: Server };

/** Also the tabs at the top of the Money pages on phones. */
export const moneyPages: NavItem[] = [
  { name: "money", label: "Overview", icon: LayoutDashboard },
  { name: "money.people", label: "People", icon: Users },
  { name: "money.subscriptions", label: "Subscriptions", icon: Repeat },
  { name: "money.history", label: "History", icon: ReceiptText },
  { name: "money.reports", label: "Reports", icon: ChartNoAxesColumn },
  { name: "money.manage", label: "Accounts", icon: Landmark },
];

const settings: NavItem = { name: "settings", label: "Settings", icon: Settings };
const about: NavItem = { name: "about", label: "About", icon: Info };

export const bottomBarItems: NavItem[] = [home, codes, money, servers, settings];

export const sidebarSections: NavSection[] = [
  { items: [home], isInBottomBar: true },
  {
    title: "Authenticator",
    items: [
      codes,
      { name: "authenticator.workspaces", label: "Workspaces", icon: Layers },
      { name: "authenticator.transfer", label: "Import and export", icon: ArrowLeftRight },
    ],
  },
  {
    title: "Money",
    items: moneyPages,
  },
  {
    title: "Infrastructure",
    items: [servers],
  },
  { title: "App", items: [settings, about], isInBottomBar: true },
];

/** Whether a page belongs to an entry of the bottom bar. Pages below "authenticator" are named "authenticator.…". */
export const isInModule = (item: NavItem, routeName: RouteRecordNameGeneric) =>
  routeName === item.name || String(routeName).startsWith(`${item.name}.`);
