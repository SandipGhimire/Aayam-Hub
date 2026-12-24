<script setup lang="ts">
import { Check, CircleAlert, CloudOff, LogIn, RefreshCw } from "@lucide/vue";
import { computed, ref } from "vue";

import type { SyncStatus } from "@/stores/Sync/createSync";
import SignInAgain from "./SignInAgain.vue";

/** With `isCompact`, phones only show the icon. */
const props = defineProps<{ status: SyncStatus; isCompact?: boolean }>();
const emit = defineEmits<{ refresh: []; showProblems: [] }>();

const badges = {
  synced: { icon: Check, label: "Synced", style: "text-success" },
  syncing: { icon: RefreshCw, label: "Syncing", style: "text-ash" },
  waiting: { icon: RefreshCw, label: "Waiting", style: "text-ash" },
  offline: { icon: CloudOff, label: "Offline", style: "text-ash" },
  problem: { icon: CircleAlert, label: "Not saved", style: "text-danger" },
  signIn: { icon: LogIn, label: "Sign in again", style: "text-danger" },
};
const badge = computed(() => badges[props.status]);

const isSigningIn = ref(false);

function press(): void {
  if (props.status === "signIn") isSigningIn.value = true;
  else if (props.status === "problem") emit("showProblems");
  else emit("refresh");
}
</script>

<!-- Whether the server has the latest changes. Tapping it syncs, or shows what needs attention. -->
<template>
  <button
    type="button"
    class="flex min-h-11 min-w-11 shrink-0 justify-center items-center gap-2 rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-surface"
    :class="badge.style"
    @click="press"
  >
    <component :is="badge.icon" :size="16" :class="{ 'animate-spin': status === 'syncing' }" />
    <span :class="{ 'max-sm:sr-only': isCompact }">{{ badge.label }}</span>
  </button>
  <SignInAgain v-model="isSigningIn" />
</template>
