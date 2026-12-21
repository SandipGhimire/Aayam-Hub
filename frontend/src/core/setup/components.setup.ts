import type { App } from "vue";

import ActionMenu from "@/components/Common/ActionMenu.vue";
import AppButton from "@/components/Common/AppButton.vue";
import AppLogo from "@/components/Common/AppLogo.vue";
import EmptyState from "@/components/Common/EmptyState.vue";
import FormField from "@/components/Common/FormField.vue";
import Loader from "@/components/Common/Loader.vue";
import Modal from "@/components/Common/Modal.vue";
import Panel from "@/components/Common/Panel.vue";
import SelectField from "@/components/Common/SelectField.vue";
import Spinner from "@/components/Common/Spinner.vue";
import ToggleSwitch from "@/components/Common/ToggleSwitch.vue";
import UserAvatar from "@/components/Common/UserAvatar.vue";

const components = {
  ActionMenu,
  AppButton,
  AppLogo,
  EmptyState,
  FormField,
  Loader,
  Modal,
  Panel,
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
