<script setup lang="ts">
withDefaults(defineProps<{ size?: number; label?: string }>(), { size: 24, label: "Loading" });
</script>

<template>
  <span
    role="status"
    :aria-label="label"
    class="inline-block shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
</template>
