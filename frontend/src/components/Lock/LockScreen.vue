<script setup lang="ts">
import { Fingerprint } from "@lucide/vue";
import { onMounted, ref } from "vue";

import LoginForm from "@/components/Auth/LoginForm.vue";
import { APP_CONFIG } from "@/core/app/config";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();

const isPrompting = ref(false);
const hasFailed = ref(false);
const usesPassword = ref(false);

async function unlock(): Promise<void> {
  if (isPrompting.value) return;
  isPrompting.value = true;
  hasFailed.value = false;
  try {
    hasFailed.value = !(await auth.unlock());
  } finally {
    isPrompting.value = false;
  }
}

onMounted(unlock);
</script>

<template>
  <div
    role="dialog"
    aria-modal="true"
    :aria-label="`${APP_CONFIG.name} is locked`"
    class="pt-safe-6 pb-safe-6 fixed inset-0 z-55 flex overflow-y-auto bg-ink px-6"
  >
    <div class="m-auto w-full max-w-sm text-center">
      <AppLogo :size="72" class="mx-auto" />
      <h1 class="mt-5 text-xl font-semibold">{{ APP_CONFIG.name }} is locked</h1>
      <p class="mt-1 text-sm break-all text-ash">{{ auth.user?.username }}</p>

      <template v-if="usesPassword">
        <LoginForm class="mt-8" :username="auth.user?.username" />
        <AppButton variant="ghost" class="mt-2 w-full" @click="usesPassword = false">Back</AppButton>
      </template>

      <div v-else class="mt-8 flex flex-col gap-2">
        <p v-if="hasFailed" role="alert" class="mb-2 text-sm text-danger">Not unlocked. Try again.</p>
        <AppButton :loading="isPrompting" @click="unlock">
          <Fingerprint v-if="!isPrompting" :size="18" />
          Unlock
        </AppButton>
        <AppButton variant="ghost" :disabled="isPrompting" @click="usesPassword = true">Use password</AppButton>
      </div>
    </div>
  </div>
</template>
