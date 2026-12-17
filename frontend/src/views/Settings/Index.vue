<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import { isBiometricAvailable } from "@/core/native/biometric";
import { isNative } from "@/core/native/platform";
import { errorMessage } from "@/core/utils/error.util";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();

const isAvailable = ref(false);
const isBusy = ref(false);
const message = ref("");

const hint = computed(() => {
  if (!isAvailable.value && !auth.isBiometricOn) return "Set up a screen lock on this phone first.";
  return "Open the app with your fingerprint, face or phone PIN. It locks 30 seconds after you leave it.";
});

onMounted(async () => {
  isAvailable.value = await isBiometricAvailable();
});

async function toggle(): Promise<void> {
  isBusy.value = true;
  message.value = "";
  try {
    if (auth.isBiometricOn) await auth.turnOffBiometric();
    else if (!(await auth.turnOnBiometric())) message.value = "Not turned on. Try again.";
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <div class="space-y-8">
    <Panel v-if="isNative" title="Security">
      <div class="flex items-center gap-4 p-4">
        <div class="min-w-0 flex-1">
          <h3 class="font-medium">Biometric sign-in</h3>
          <p class="mt-0.5 text-sm text-ash">{{ hint }}</p>
          <p v-if="message" role="alert" class="mt-1 text-sm text-danger">{{ message }}</p>
        </div>
        <ToggleSwitch
          label="Biometric sign-in"
          :checked="auth.isBiometricOn"
          :disabled="isBusy || (!isAvailable && !auth.isBiometricOn)"
          @toggle="toggle"
        />
      </div>
    </Panel>

    <Panel title="Account">
      <div class="flex flex-wrap items-center justify-between gap-4 p-4">
        <span class="min-w-0 break-all">{{ auth.user?.username }}</span>
        <AppButton variant="danger" @click="auth.logout">Sign out</AppButton>
      </div>
    </Panel>
  </div>
</template>
