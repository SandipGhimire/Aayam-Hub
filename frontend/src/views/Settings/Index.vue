<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";

import { signOut } from "@/core/app/signOut";
import { remindOptions } from "@/core/lib/subscriptions";
import { isBiometricAvailable } from "@/core/native/security";
import { isNative } from "@/core/native/platform";
import { errorMessage } from "@/core/utils/error.util";
import { LOCK_OPTIONS, useSettingsStore } from "@/stores/App/settings.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
const settings = useSettingsStore();

const isAvailable = ref(false);
const isBusy = ref(false);
const message = ref("");

const hint = computed(() => {
  if (!isAvailable.value && !auth.isBiometricOn) return "Set up a screen lock on this phone first.";
  return "Open the app with your fingerprint, face or phone PIN. This also keeps your codes on this phone for use without internet.";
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
      <SelectField
        v-if="auth.isBiometricOn"
        v-model="settings.lockAfterMs"
        label="Lock after leaving the app"
        :options="LOCK_OPTIONS"
        class="p-4"
      />
    </Panel>

    <Panel title="Authenticator">
      <RouterLink
        :to="{ name: 'authenticator.transfer' }"
        class="flex items-center gap-4 rounded-xl p-4 transition-colors hover:bg-surface"
      >
        <div class="min-w-0 flex-1">
          <h3 class="font-medium">Import and export</h3>
          <p class="mt-0.5 text-sm text-ash">Backup files and Google Authenticator</p>
        </div>
        <ChevronRight :size="20" class="shrink-0 text-ash" />
      </RouterLink>
    </Panel>

    <Panel title="Money">
      <div class="p-4">
        <SelectField
          v-model="settings.remindDays"
          label="Remind me before a subscription renews"
          :options="remindOptions(settings.remindDays)"
        />
        <p class="mt-1.5 text-sm text-ash">For new subscriptions. Each one can have its own.</p>
      </div>
    </Panel>

    <Panel title="Account">
      <div class="flex flex-wrap items-center justify-between gap-4 p-4">
        <span class="min-w-0 break-all">{{ auth.user?.username }}</span>
        <AppButton variant="danger" @click="signOut">Sign out</AppButton>
      </div>
    </Panel>

    <Panel title="Notifications">
      <RouterLink
        :to="{ name: 'settings.notifications' }"
        class="flex items-center gap-4 rounded-xl p-4 transition-colors hover:bg-surface"
      >
        <div class="min-w-0 flex-1">
          <h3 class="font-medium">Push & local notifications</h3>
          <p class="mt-0.5 text-sm text-ash">Check device registration and send test alerts</p>
        </div>
        <ChevronRight :size="20" class="shrink-0 text-ash" />
      </RouterLink>
    </Panel>
  </div>
</template>
