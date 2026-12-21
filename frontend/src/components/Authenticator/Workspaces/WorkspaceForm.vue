<script setup lang="ts">
import { Check } from "@lucide/vue";
import { computed, ref, watch } from "vue";

import type { Workspace } from "@/core/types/authenticator/authenticator.type";
import { errorMessage } from "@/core/utils/error.util";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";

/** Adds a workspace when none is given. */
const props = defineProps<{ workspace: Workspace | null }>();
const isOpen = defineModel<boolean>({ required: true });

const MAX_LENGTH = 100;
const COLORS = [
  { value: "#7ec1f0", name: "Blue" },
  { value: "#7fd6a4", name: "Green" },
  { value: "#f0b429", name: "Amber" },
  { value: "#f58a8a", name: "Red" },
  { value: "#c4a1f5", name: "Purple" },
  { value: "#f59ac8", name: "Pink" },
  { value: "#f29b5c", name: "Orange" },
  { value: "#98a1b0", name: "Grey" },
];

const store = useAuthenticatorStore();

const name = ref("");
const color = ref("");
const nameError = ref("");
const message = ref("");

/** Includes the workspace's own colour when it is not one of the usual ones. */
const colors = computed(() => {
  const own = props.workspace?.color;
  return own && !COLORS.some(({ value }) => value === own) ? [...COLORS, { value: own, name: "Current" }] : COLORS;
});

watch(isOpen, (open) => {
  if (!open) return;
  name.value = props.workspace?.name ?? "";
  color.value = props.workspace?.color ?? COLORS[0]!.value;
  nameError.value = "";
  message.value = "";
});

async function save(): Promise<void> {
  const input = { name: name.value.trim(), color: color.value };
  nameError.value = input.name ? "" : "Enter a name.";
  if (nameError.value) return;
  try {
    if (props.workspace) await store.updateWorkspace(props.workspace.id, input);
    else await store.addWorkspace(input);
    isOpen.value = false;
  } catch (error) {
    message.value = errorMessage(error);
  }
}
</script>

<template>
  <Modal v-model="isOpen" :title="workspace ? 'Edit workspace' : 'Add workspace'">
    <form class="mt-5 space-y-5" novalidate @submit.prevent="save">
      <FormField
        v-model="name"
        label="Name"
        placeholder="Work"
        autocomplete="off"
        :maxlength="MAX_LENGTH"
        :error="nameError"
      />
      <fieldset>
        <legend class="mb-2 text-sm font-medium">Colour</legend>
        <div class="flex flex-wrap gap-2">
          <label
            v-for="option in colors"
            :key="option.value"
            class="relative flex size-11 cursor-pointer items-center justify-center rounded-full border-2 border-transparent has-checked:border-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal"
          >
            <input v-model="color" type="radio" name="color" :value="option.value" class="sr-only" />
            <span class="sr-only">{{ option.name }}</span>
            <span
              class="flex size-8 items-center justify-center rounded-full text-ink"
              :style="{ backgroundColor: option.value }"
            >
              <Check v-if="color === option.value" :size="16" />
            </span>
          </label>
        </div>
      </fieldset>
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <AppButton type="submit" class="w-full">Save</AppButton>
    </form>
  </Modal>
</template>
