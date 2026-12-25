<script setup lang="ts">
import { ScanQrCode } from "@lucide/vue";
import { computed, ref, shallowRef } from "vue";

import { APP_CONFIG } from "@/core/app/config";
import { parseGoogleExport, type GoogleExportPart } from "@/core/lib/googleTransfer";
import { isNative } from "@/core/native/platform";
import { scanQr } from "@/core/native/device";
import type { ImportSummary, Workspace } from "@/core/types/authenticator/authenticator.type";
import { errorMessage } from "@/core/utils/error.util";
import { describeImport } from "@/core/utils/common.util";
import { useTransferStore } from "@/stores/Authenticator/transfer.store";
import ImportReview from "./ImportReview.vue";

defineProps<{ workspace: Workspace }>();

/** The codes scanned so far. A large export is split into several. */
const parts = shallowRef<GoogleExportPart[]>([]);
const isReviewing = ref(false);
const isBusy = ref(false);
const message = ref("");
const result = ref("");

const total = computed(() => parts.value[0]?.count ?? 0);
const accounts = computed(() => parts.value.flatMap((part) => part.accounts));
const skipped = computed(() => parts.value.reduce((sum, part) => sum + part.skipped, 0));

function reset(): void {
  parts.value = [];
  isReviewing.value = false;
  message.value = "";
}

function read(code: string): void {
  const part = parseGoogleExport(code);
  // A code of another export starts over.
  const collected = parts.value.filter(({ batchId }) => batchId === part.batchId);
  if (collected.some(({ index }) => index === part.index)) {
    message.value = "You already scanned this one. Go to the next code in Google Authenticator.";
    return;
  }
  parts.value = [...collected, part].sort((a, b) => a.index - b.index);
  isReviewing.value = parts.value.length === part.count;
}

async function scan(): Promise<void> {
  isBusy.value = true;
  message.value = "";
  result.value = "";
  try {
    const code = await scanQr("Point the camera at the Google Authenticator export");
    if (code !== null) read(code);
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

const handedOver = useTransferStore().takeScannedCode();
if (handedOver) {
  try {
    read(handedOver);
  } catch (error) {
    message.value = errorMessage(error);
  }
}
</script>

<template>
  <ImportReview
    v-if="isReviewing"
    :accounts="accounts"
    :unusable="skipped"
    :workspace="workspace"
    @done="finish"
    @cancel="reset"
  />
  <p v-else-if="!isNative" class="text-sm text-ash">
    This needs a camera. Open {{ APP_CONFIG.name }} on your phone, and the accounts appear here too.
  </p>
  <div v-else class="space-y-4">
    <p v-if="total > 0" class="text-sm" role="status">
      Scanned {{ parts.length }} of {{ total }} codes. Tap Next in Google Authenticator, then scan again.
    </p>
    <p v-else class="text-sm text-ash">
      On the other phone, open Google Authenticator and choose Transfer accounts, then Export accounts.
    </p>
    <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
    <p v-if="result" role="status" class="text-sm text-success">{{ result }}</p>
    <div class="flex flex-wrap gap-2">
      <AppButton variant="secondary" :loading="isBusy" @click="scan">
        <ScanQrCode v-if="!isBusy" :size="18" />
        {{ total > 0 ? "Scan next code" : "Scan code" }}
      </AppButton>
      <AppButton v-if="total > 0" variant="ghost" :disabled="isBusy" @click="isReviewing = true">
        Continue without the rest
      </AppButton>
    </div>
  </div>
</template>
