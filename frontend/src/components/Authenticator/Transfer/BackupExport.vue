<script setup lang="ts">
import { Download } from "@lucide/vue";
import { ref } from "vue";

import { backupFileName, encryptBackup, MIN_PASSWORD_LENGTH } from "@/core/lib/backup";
import { toOtpDetails } from "@/core/lib/otp";
import { confirmIdentity } from "@/core/native/security";
import { saveFile } from "@/core/native/device";
import type { Account } from "@/core/types/authenticator/authenticator.type";
import { errorMessage } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import AccountPicker from "./AccountPicker.vue";

const props = defineProps<{ accounts: Account[] }>();

const toast = useToastStore();

const selected = ref(props.accounts.map(({ id }) => id));
const password = ref("");
const repeated = ref("");
const errors = ref({ password: "", repeated: "" });
const isBusy = ref(false);
const message = ref("");

async function save(): Promise<void> {
  message.value = "";
  errors.value = {
    password: password.value.length < MIN_PASSWORD_LENGTH ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : "",
    repeated: repeated.value !== password.value ? "The passwords are not the same." : "",
  };
  if (errors.value.password || errors.value.repeated) return;

  isBusy.value = true;
  try {
    if (!(await confirmIdentity("Export your accounts"))) return;
    const chosen = props.accounts.filter(({ id }) => selected.value.includes(id)).map(toOtpDetails);
    const name = backupFileName();
    saveFile(name, await encryptBackup(chosen, password.value));
    password.value = "";
    repeated.value = "";
    toast.show(`Backup saved to your downloads as ${name}`);
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <p v-if="accounts.length === 0" class="text-sm text-ash">This workspace has no accounts to export.</p>
  <form v-else class="space-y-4" novalidate @submit.prevent="save">
    <AccountPicker v-model="selected" :accounts="accounts" />
    <div class="grid gap-4 sm:grid-cols-2">
      <FormField
        v-model="password"
        label="Backup password"
        type="password"
        autocomplete="new-password"
        :error="errors.password"
      />
      <FormField
        v-model="repeated"
        label="Repeat password"
        type="password"
        autocomplete="new-password"
        :error="errors.repeated"
      />
    </div>
    <p class="text-sm text-ash">Without this password the file can't be opened. Nobody can reset it for you.</p>
    <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
    <AppButton type="submit" :loading="isBusy" :disabled="selected.length === 0">
      <Download v-if="!isBusy" :size="18" />
      Save backup file
    </AppButton>
  </form>
</template>
