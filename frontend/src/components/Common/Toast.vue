<script setup lang="ts">
import { useToastStore } from "@/stores/App/toast.store";

const toast = useToastStore();
</script>

<!-- The outer element always exists, because screen readers only announce changes inside it. -->
<template>
  <div role="status" class="bottom-safe-20 pointer-events-none fixed inset-x-4 z-52 flex justify-center lg:bottom-8">
    <Transition name="toast">
      <p
        v-if="toast.text"
        class="max-w-md rounded-xl border border-line bg-surface px-4 py-3 text-sm font-medium shadow-xl shadow-black/40"
      >
        {{ toast.text }}
      </p>
    </Transition>
  </div>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
}
</style>
