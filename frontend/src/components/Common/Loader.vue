<script setup lang="ts">
import { useLoaderStore } from "@/stores/App/loader.store";

const loader = useLoaderStore();
</script>

<!-- Thin bar at the top of the screen while anything in the loader store is running. -->
<template>
  <div
    v-if="loader.isAnyLoading"
    role="status"
    aria-label="Loading"
    class="pointer-events-none fixed inset-x-0 top-0 z-60 h-0.5 overflow-hidden"
  >
    <div class="bar h-full w-1/3 bg-signal" />
  </div>
</template>

<style scoped>
.bar {
  animation: slide 1.1s ease-in-out infinite;
}

@keyframes slide {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(300%);
  }
}
</style>
