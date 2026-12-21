<script setup lang="ts">
import { Check, CircleAlert, CloudOff, LogIn, RefreshCw } from "@lucide/vue";
import { computed, ref } from "vue";

import { useSyncStore } from "@/stores/Authenticator/sync.store";
import SignInAgain from "./SignInAgain.vue";
import SyncProblems from "./SyncProblems.vue";

const sync = useSyncStore();

const badges = {
  synced: { icon: Check, label: "Synced", style: "text-success" },
  syncing: { icon: RefreshCw, label: "Syncing", style: "text-ash" },
  waiting: { icon: RefreshCw, label: "Waiting", style: "text-ash" },
  offline: { icon: CloudOff, label: "Offline", style: "text-ash" },
  problem: { icon: CircleAlert, label: "Not saved", style: "text-danger" },
  signIn: { icon: LogIn, label: "Sign in again", style: "text-danger" },
};
const badge = computed(() => badges[sync.status]);

const isSigningIn = ref(false);
const isShowingProblems = ref(false);

function press(): void {
  if (sync.status === "signIn") isSigningIn.value = true;
  else if (sync.status === "problem") isShowingProblems.value = true;
  else void sync.refresh();
}
</script>

<!-- Whether the server has the latest changes. Tapping it syncs, or shows what needs attention. -->
<template>
  <button
    type="button"
    class="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-surface"
    :class="badge.style"
    @click="press"
  >
    <component :is="badge.icon" :size="16" :class="{ 'animate-spin': sync.status === 'syncing' }" />
    {{ badge.label }}
  </button>
  <SignInAgain v-model="isSigningIn" />
  <SyncProblems v-model="isShowingProblems" />
</template>
