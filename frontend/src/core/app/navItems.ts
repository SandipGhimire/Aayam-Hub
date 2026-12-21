import { House, Info, KeyRound, Settings, type LucideIcon } from "@lucide/vue";

export interface NavItem {
  /** Route name. */
  name: string;
  label: string;
  icon: LucideIcon;
}

/** Entries of the sidebar and the bottom bar. */
export const navItems: NavItem[] = [
  { name: "home", label: "Home", icon: House },
  { name: "authenticator", label: "Codes", icon: KeyRound },
  { name: "settings", label: "Settings", icon: Settings },
  { name: "about", label: "About", icon: Info },
];
