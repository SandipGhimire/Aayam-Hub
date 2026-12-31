<script setup lang="ts">
import { CloudOff, RefreshCw, WifiOff } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  isRetrying?: boolean;
  reason?: "device" | "server";
}>();

const emit = defineEmits<{ retry: [] }>();

const isServerDown = computed(() => props.reason === "server");
</script>

<template>
  <EmptyState
    :icon="isServerDown ? CloudOff : WifiOff"
    :title="isServerDown ? 'Server unreachable' : 'You are offline'"
    :text="
      isServerDown
        ? 'Could not connect to the Aayam Hub backend. Check if the server is running, then pull down or tap Retry.'
        : 'Server monitoring and power controls require an active connection. Reconnect and pull down or tap Retry.'
    "
  >
    <AppButton :disabled="isRetrying" @click="emit('retry')">
      <RefreshCw :size="16" :class="{ 'animate-spin': isRetrying }" />
      {{ isRetrying ? "Retrying..." : "Retry" }}
    </AppButton>
  </EmptyState>
</template>
