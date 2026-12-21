<script setup lang="ts">
import { Keyboard, ScanQrCode } from "@lucide/vue";
import { ref, watch } from "vue";
import { useRouter } from "vue-router";

import { isGoogleExport } from "@/core/lib/googleTransfer";
import { parseOtpAuthUri } from "@/core/lib/otp";
import { isNative } from "@/core/native/platform";
import { scanQr } from "@/core/native/device";
import type { OtpDetails } from "@/core/types/authenticator/authenticator.type";
import { errorMessage } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useTransferStore } from "@/stores/Authenticator/transfer.store";
import AccountForm from "./AccountForm.vue";

const isOpen = defineModel<boolean>({ required: true });

const router = useRouter();
const store = useAuthenticatorStore();
const toast = useToastStore();
const transfer = useTransferStore();

const isManual = ref(!isNative);
const isBusy = ref(false);
const message = ref("");

watch(isOpen, (open) => {
  if (!open) return;
  isManual.value = !isNative;
  message.value = "";
});

/** Runs one way of adding an account and shows what went wrong. */
async function attempt(task: () => Promise<void>): Promise<void> {
  if (isBusy.value) return;
  isBusy.value = true;
  message.value = "";
  try {
    await task();
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}

async function add(details: OtpDetails): Promise<void> {
  const { added } = await store.addAccounts([details]);
  if (added === 0) throw new Error(`This account is already in ${store.activeWorkspace?.name}.`);
  isOpen.value = false;
  toast.show(`${details.name} added`);
}

async function scan(): Promise<void> {
  const text = await scanQr("Point the camera at the 2FA QR code");
  if (text === null) return;
  if (isGoogleExport(text)) {
    transfer.scannedCode = text;
    isOpen.value = false;
    await router.push({ name: "authenticator.transfer" });
    return;
  }
  await add(parseOtpAuthUri(text));
}
</script>

<template>
  <Modal v-model="isOpen" title="Add account">
    <p class="mt-1 text-sm text-ash">It goes into {{ store.activeWorkspace?.name }}.</p>
    <p v-if="message" role="alert" class="mt-3 text-sm text-danger">{{ message }}</p>

    <AccountForm v-if="isManual" class="mt-5" :is-busy="isBusy" @submit="(details) => attempt(() => add(details))" />
    <div v-else class="mt-5 flex flex-col gap-2">
      <AppButton :loading="isBusy" @click="attempt(scan)">
        <ScanQrCode v-if="!isBusy" :size="18" />
        Scan QR code
      </AppButton>
      <AppButton variant="secondary" :disabled="isBusy" @click="((isManual = true), (message = ''))">
        <Keyboard :size="18" />
        Enter by hand
      </AppButton>
    </div>
  </Modal>
</template>
