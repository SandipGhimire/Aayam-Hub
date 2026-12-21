<script setup lang="ts">
import { computed, ref } from "vue";

import type { ImportSummary, OtpDetails, Workspace } from "@/core/types/authenticator/authenticator.type";
import { errorMessage } from "@/core/utils/error.util";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import AccountPicker from "./AccountPicker.vue";

/** `unusable` counts accounts that were found but can't be imported. */
const props = defineProps<{ accounts: OtpDetails[]; unusable: number; workspace: Workspace }>();
const emit = defineEmits<{ done: [summary: ImportSummary]; cancel: [] }>();

const store = useAuthenticatorStore();

const items = computed(() => props.accounts.map((account, index) => ({ ...account, id: String(index) })));
const selected = ref(items.value.map(({ id }) => id));
const isBusy = ref(false);
const message = ref("");

async function importSelected(): Promise<void> {
  isBusy.value = true;
  message.value = "";
  try {
    const chosen = items.value.filter(({ id }) => selected.value.includes(id));
    emit("done", await store.addAccounts(chosen, props.workspace.id));
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<!-- The last step of every import: choose from what was found. -->
<template>
  <div class="space-y-4">
    <AccountPicker v-if="accounts.length > 0" v-model="selected" :accounts="items" />
    <p v-else class="text-sm text-ash">There are no accounts to import.</p>
    <p v-if="unusable > 0" class="text-sm text-ash">
      {{ unusable === 1 ? "1 more account was" : `${unusable} more accounts were` }} found, but this app can't use
      {{ unusable === 1 ? "it" : "them" }}.
    </p>
    <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
    <div class="flex flex-wrap gap-2">
      <AppButton :loading="isBusy" :disabled="selected.length === 0" @click="importSelected">
        Import into {{ workspace.name }}
      </AppButton>
      <AppButton variant="ghost" :disabled="isBusy" @click="$emit('cancel')">Cancel</AppButton>
    </div>
  </div>
</template>
