<script setup lang="ts">
import { CloudOff } from "@lucide/vue";
import { ref } from "vue";

import SignInAgain from "@/components/Sync/SignInAgain.vue";
import { useAuthStore } from "@/stores/Auth/auth.store";
import { useMoneySyncStore } from "@/stores/Money/moneySync.store";

const auth = useAuthStore();
const sync = useMoneySyncStore();
const isSigningIn = ref(false);
</script>

<!-- Shown while nothing is known yet. -->
<template>
  <EmptyState
    v-if="auth.needsSignIn"
    :icon="CloudOff"
    title="Sign in again"
    text="Your session has ended, and nothing of Money is saved on this phone."
  >
    <AppButton @click="isSigningIn = true">Sign in</AppButton>
    <SignInAgain v-model="isSigningIn" />
  </EmptyState>
  <EmptyState v-else-if="sync.failure" :icon="CloudOff" title="Could not load Money" :text="sync.failure">
    <AppButton :loading="sync.status === 'syncing'" @click="sync.sync">Try again</AppButton>
  </EmptyState>
  <div v-else class="flex justify-center py-16 text-ash"><Spinner label="Loading Money" /></div>
</template>
