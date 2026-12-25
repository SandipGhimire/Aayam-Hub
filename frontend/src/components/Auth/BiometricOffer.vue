<script setup lang="ts">
import { ref } from "vue";
import { storeToRefs } from "pinia";

import { APP_CONFIG } from "@/core/app/config";
import { errorMessage } from "@/core/utils/error.util";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
const { shouldOfferBiometric } = storeToRefs(auth);

const isBusy = ref(false);
const message = ref("");

async function turnOn(): Promise<void> {
  isBusy.value = true;
  message.value = "";
  try {
    if (!(await auth.turnOnBiometric())) message.value = "That didn't go through. You can try again.";
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<!-- Shown once after a password login on a phone. -->
<template>
  <Modal v-model="shouldOfferBiometric" title="Skip the password next time?">
    <p class="mt-2 text-sm leading-relaxed text-ash">
      Open {{ APP_CONFIG.name }} with your fingerprint, face or phone PIN. Without this, you sign in with your password every
      time the app starts.
    </p>
    <p v-if="message" role="alert" class="mt-3 text-sm text-danger">{{ message }}</p>
    <div class="mt-6 flex flex-col gap-2">
      <AppButton :loading="isBusy" @click="turnOn">Turn on</AppButton>
      <AppButton variant="ghost" :disabled="isBusy" @click="shouldOfferBiometric = false">Not now</AppButton>
    </div>
  </Modal>
</template>
