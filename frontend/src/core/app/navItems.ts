import { ArrowLeftRight, House, Info, KeyRound, Layers, Settings, type LucideIcon } from "@lucide/vue";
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
const settings: NavItem = { name: "settings", label: "Settings", icon: Settings };
const about: NavItem = { name: "about", label: "About", icon: Info };

export const bottomBarItems: NavItem[] = [home, codes, settings, about];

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
  { title: "App", items: [settings, about], isInBottomBar: true },
];

/** Whether a page belongs to an entry of the bottom bar. Pages below "authenticator" are named "authenticator.…". */
export const isInModule = (item: NavItem, routeName: RouteRecordNameGeneric) =>
  routeName === item.name || String(routeName).startsWith(`${item.name}.`);
