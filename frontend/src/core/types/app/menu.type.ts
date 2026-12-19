import type { LucideIcon } from "@lucide/vue";

/** An entry of `ActionMenu`. */
export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  /** Shows a dot in this colour instead of an icon. */
  color?: string;
  /** Set on every entry of a list where one is chosen. */
  isChecked?: boolean;
  isDanger?: boolean;
  isDisabled?: boolean;
  action: () => void;
}
