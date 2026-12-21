<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";

import { MAX_NAME_LENGTH } from "@/core/lib/otp";
import type { Account, AccountChanges } from "@/core/types/authenticator/authenticator.type";
import { errorMessage } from "@/core/utils/error.util";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";

const props = defineProps<{ account: Account | null }>();
const isOpen = defineModel<boolean>({ required: true });

const store = useAuthenticatorStore();

const form = reactive({ name: "", username: "", workspaceId: "" });
const nameError = ref("");
const message = ref("");

const workspaces = computed(() => store.workspaces.map(({ id, name }) => ({ value: id, label: name })));

watch(isOpen, (open) => {
  if (!open || !props.account) return;
  const { name, username, workspaceId } = props.account;
  Object.assign(form, { name, username, workspaceId });
  nameError.value = "";
  message.value = "";
});

async function save(): Promise<void> {
  const { account } = props;
  if (!account) return;
  const next = { ...form, name: form.name.trim(), username: form.username.trim() };
  nameError.value = next.name ? "" : "Enter a name.";
  if (nameError.value) return;

  // Only what changed, so that an edit made on another device meanwhile is not undone.
  const changes: AccountChanges = {};
  if (next.name !== account.name) changes.name = next.name;
  if (next.username !== account.username) changes.username = next.username;
  if (next.workspaceId !== account.workspaceId) changes.workspaceId = next.workspaceId;
  try {
    if (Object.keys(changes).length > 0) await store.updateAccount(account.id, changes);
    isOpen.value = false;
  } catch (error) {
    message.value = errorMessage(error);
  }
}
</script>

<template>
  <Modal v-model="isOpen" title="Edit account">
    <form class="mt-5 space-y-4" novalidate @submit.prevent="save">
      <FormField v-model="form.name" label="Name" autocomplete="off" :maxlength="MAX_NAME_LENGTH" :error="nameError" />
      <FormField
        v-model="form.username"
        label="Username (optional)"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        :maxlength="MAX_NAME_LENGTH"
      />
      <SelectField v-model="form.workspaceId" label="Workspace" :options="workspaces" />
      <p class="text-sm text-ash">The secret key can't be changed. If you got a new one, add the account again.</p>
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <AppButton type="submit" class="w-full">Save</AppButton>
    </form>
  </Modal>
</template>
