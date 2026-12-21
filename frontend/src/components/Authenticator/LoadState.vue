<script setup lang="ts">
import { CloudOff } from "@lucide/vue";

import { useSyncStore } from "@/stores/Authenticator/sync.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
const sync = useSyncStore();
</script>

<!-- Shown while the accounts are not known yet. -->
<template>
  <EmptyState
    v-if="auth.needsSignIn"
    :icon="CloudOff"
    title="Sign in again"
    text="Your session has ended, and there are no codes saved on this phone."
  />
  <EmptyState v-else-if="sync.failure" :icon="CloudOff" title="Could not load your accounts" :text="sync.failure">
    <AppButton :loading="sync.status === 'syncing'" @click="sync.sync">Try again</AppButton>
  </EmptyState>
  <div v-else class="flex justify-center py-16 text-ash"><Spinner label="Loading your accounts" /></div>
</template>
