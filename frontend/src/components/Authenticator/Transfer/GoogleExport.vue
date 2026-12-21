<script setup lang="ts">
import { QrCode } from "@lucide/vue";
import { computed, ref } from "vue";

import { buildGoogleExport, GOOGLE_PERIOD } from "@/core/lib/googleTransfer";
import { confirmIdentity } from "@/core/native/security";
import type { Account } from "@/core/types/authenticator/authenticator.type";
import { errorMessage } from "@/core/utils/error.util";
import AccountPicker from "./AccountPicker.vue";

const props = defineProps<{ accounts: Account[] }>();

/** Google's format can't carry another period. Such an account would show wrong codes there. */
const usable = computed(() => props.accounts.filter(({ period }) => period === GOOGLE_PERIOD));
const leftOut = computed(() => props.accounts.length - usable.value.length);

const selected = ref(usable.value.map(({ id }) => id));
const isBusy = ref(false);
const message = ref("");
const isShowing = ref(false);
const images = ref<string[]>([]);
const page = ref(0);

async function show(): Promise<void> {
  isBusy.value = true;
  message.value = "";
  try {
    if (!(await confirmIdentity("Export your accounts"))) return;
    const { toDataURL } = await import("qrcode");
    const links = buildGoogleExport(usable.value.filter(({ id }) => selected.value.includes(id)));
    images.value = await Promise.all(links.map((link) => toDataURL(link, { width: 640, margin: 3 })));
    page.value = 0;
    isShowing.value = true;
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <div class="space-y-4">
    <p v-if="accounts.length === 0" class="text-sm text-ash">This workspace has no accounts to export.</p>
    <p v-else-if="leftOut > 0" class="text-sm text-ash">
      {{ leftOut === 1 ? "1 account is" : `${leftOut} accounts are` }} not listed, because Google Authenticator only
      supports codes that change every {{ GOOGLE_PERIOD }} seconds.
    </p>
    <template v-if="usable.length > 0">
      <AccountPicker v-model="selected" :accounts="usable" />
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <AppButton :loading="isBusy" :disabled="selected.length === 0" @click="show">
        <QrCode v-if="!isBusy" :size="18" />
        Show QR code
      </AppButton>
    </template>

    <Modal v-model="isShowing" title="Scan with Google Authenticator">
      <p class="mt-2 text-sm leading-relaxed text-ash">
        On the other phone, open Google Authenticator and scan this code. Anyone who sees it can copy your accounts.
      </p>
      <img
        :src="images[page]"
        :alt="`QR code ${page + 1} of ${images.length}`"
        class="mx-auto mt-4 aspect-square w-full max-w-80 rounded-xl"
      />
      <div v-if="images.length > 1" class="mt-4 flex items-center justify-between gap-2">
        <AppButton variant="secondary" :disabled="page === 0" @click="page--">Previous</AppButton>
        <span class="text-sm text-ash" role="status">{{ page + 1 }} of {{ images.length }}</span>
        <AppButton variant="secondary" :disabled="page === images.length - 1" @click="page++">Next</AppButton>
      </div>
    </Modal>
  </div>
</template>
