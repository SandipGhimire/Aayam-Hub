<script setup lang="ts">
import type { LucideIcon } from "@lucide/vue";

/** An icon in the colour of an account or category. */
defineProps<{ icon: LucideIcon; color?: string }>();
</script>

<template>
  <span
    aria-hidden="true"
    class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-ash"
    :style="color ? { color, backgroundColor: `${color}1f` } : undefined"
  >
    <component :is="icon" :size="19" />
  </span>
</template>
