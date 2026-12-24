import type { App } from "vue";

import ActionMenu from "@/components/Common/ActionMenu.vue";
import AppButton from "@/components/Common/AppButton.vue";
import AppLogo from "@/components/Common/AppLogo.vue";
import ColorField from "@/components/Common/ColorField.vue";
import DateField from "@/components/Common/Calendar/DateField.vue";
import DateRangeField from "@/components/Common/Calendar/DateRangeField.vue";
import EmptyState from "@/components/Common/EmptyState.vue";
import FormField from "@/components/Common/FormField.vue";
import Loader from "@/components/Common/Loader.vue";
import Modal from "@/components/Common/Modal.vue";
import Panel from "@/components/Common/Panel.vue";
import SegmentedField from "@/components/Common/SegmentedField.vue";
import SelectField from "@/components/Common/SelectField.vue";
import Spinner from "@/components/Common/Spinner.vue";
import ToggleSwitch from "@/components/Common/ToggleSwitch.vue";
import UserAvatar from "@/components/Common/UserAvatar.vue";

const components = {
  ActionMenu,
  AppButton,
  AppLogo,
  ColorField,
  DateField,
  DateRangeField,
  EmptyState,
  FormField,
  Loader,
  Modal,
  Panel,
  SegmentedField,
  SelectField,
  Spinner,
  ToggleSwitch,
  UserAvatar,
};

/** Makes the shared components usable in every template without an import. */
export function setupComponents(app: App): void {
  for (const [name, component] of Object.entries(components)) app.component(name, component);
}

type SharedComponents = typeof components;

declare module "vue" {
  interface GlobalComponents extends SharedComponents {}
}
