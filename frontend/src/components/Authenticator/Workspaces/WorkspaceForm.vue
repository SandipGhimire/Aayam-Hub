<script setup lang="ts">
import { ref, watch } from "vue";

import type { Workspace } from "@/core/types/authenticator/authenticator.type";
import { DEFAULT_COLOR } from "@/core/utils/color.util";
import { errorMessage } from "@/core/utils/error.util";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";

/** Adds a workspace when none is given. */
const props = defineProps<{ workspace: Workspace | null }>();
const isOpen = defineModel<boolean>({ required: true });

const MAX_LENGTH = 100;

const store = useAuthenticatorStore();

const name = ref("");
const color = ref("");
const nameError = ref("");
const message = ref("");

watch(isOpen, (open) => {
  if (!open) return;
  name.value = props.workspace?.name ?? "";
  color.value = props.workspace?.color ?? DEFAULT_COLOR;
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
      <ColorField v-model="color" />
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <AppButton type="submit" class="w-full">Save</AppButton>
    </form>
  </Modal>
</template>
