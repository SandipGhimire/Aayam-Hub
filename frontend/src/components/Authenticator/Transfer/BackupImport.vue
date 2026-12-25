<script setup lang="ts">
import { FileUp } from "@lucide/vue";
import { ref, shallowRef } from "vue";

import { BackupError, decryptBackup, isBackupFile } from "@/core/lib/backup";
import { OtpError, readOtpDetails } from "@/core/lib/otp";
import { pickFile } from "@/core/native/device";
import type { ImportSummary, OtpDetails, Workspace } from "@/core/types/authenticator/authenticator.type";
import { errorMessage } from "@/core/utils/error.util";
import { describeImport } from "@/core/utils/common.util";
import ImportReview from "./ImportReview.vue";

defineProps<{ workspace: Workspace }>();

/** Far more than any real backup. Stops a wrongly chosen video from filling the memory. */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const file = shallowRef<{ name: string; bytes: Uint8Array<ArrayBuffer> } | null>(null);
const password = ref("");
const found = shallowRef<{ accounts: OtpDetails[]; unusable: number } | null>(null);
const isBusy = ref(false);
const message = ref("");
const result = ref("");

function reset(): void {
  file.value = null;
  password.value = "";
  found.value = null;
  message.value = "";
}

async function choose(): Promise<void> {
  reset();
  result.value = "";
  try {
    const picked = await pickFile("application/octet-stream");
    if (!picked) return;
    const bytes = picked.size <= MAX_FILE_SIZE ? new Uint8Array(await picked.arrayBuffer()) : new Uint8Array();
    if (!isBackupFile(bytes)) throw new BackupError(`${picked.name} is not an Authenticator backup.`);
    file.value = { name: picked.name, bytes };
  } catch (error) {
    message.value = errorMessage(error);
  }
}

async function open(): Promise<void> {
  if (!file.value || isBusy.value) return;
  isBusy.value = true;
  message.value = "";
  try {
    const accounts: OtpDetails[] = [];
    let unusable = 0;
    for (const entry of await decryptBackup(file.value.bytes, password.value)) {
      try {
        accounts.push(readOtpDetails(entry));
      } catch (error) {
        if (!(error instanceof OtpError)) throw error;
        unusable++;
      }
    }
    password.value = "";
    found.value = { accounts, unusable };
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}

function finish(summary: ImportSummary): void {
  reset();
  result.value = describeImport(summary);
}
</script>

<template>
  <ImportReview
    v-if="found"
    :accounts="found.accounts"
    :unusable="found.unusable"
    :workspace="workspace"
    @done="finish"
    @cancel="reset"
  />
  <form v-else-if="file" class="space-y-4" novalidate @submit.prevent="open">
    <p class="text-sm break-all">{{ file.name }}</p>
    <FormField v-model="password" label="Password of this backup" type="password" autocomplete="off" :error="message" />
    <div class="flex flex-wrap gap-2">
      <AppButton type="submit" :loading="isBusy" :disabled="!password">Open backup</AppButton>
      <AppButton variant="ghost" :disabled="isBusy" @click="reset">Cancel</AppButton>
    </div>
  </form>
  <div v-else class="space-y-4">
    <p class="text-sm text-ash">Open an <code class="font-mono">.auth.bak</code> file from this app or the older one.</p>
    <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
    <p v-if="result" role="status" class="text-sm text-success">{{ result }}</p>
    <AppButton variant="secondary" @click="choose">
      <FileUp :size="18" />
      Choose file
    </AppButton>
  </div>
</template>
