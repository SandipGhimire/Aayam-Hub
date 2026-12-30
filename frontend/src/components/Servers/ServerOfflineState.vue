<script setup lang="ts">
import { RefreshCw, WifiOff } from "@lucide/vue";

defineProps<{
  isRetrying?: boolean;
}>();

const emit = defineEmits<{ retry: [] }>();
</script>

<template>
  <EmptyState
    :icon="WifiOff"
    title="You are offline"
    text="Server monitoring and power controls require an active connection. Reconnect and pull down or tap Retry."
  >
    <AppButton :disabled="isRetrying" @click="emit('retry')">
      <RefreshCw :size="16" :class="{ 'animate-spin': isRetrying }" />
      {{ isRetrying ? "Retrying..." : "Retry" }}
    </AppButton>
  </EmptyState>
</template>
