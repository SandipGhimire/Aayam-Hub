<script setup lang="ts">
import type { LucideIcon } from "@lucide/vue";

defineProps<{ icon: LucideIcon; title: string; text?: string }>();
</script>

<template>
  <div class="flex flex-col items-center px-6 py-12 text-center">
    <component :is="icon" :size="32" class="text-ash" />
    <h1 class="mt-4 text-lg font-semibold">{{ title }}</h1>
    <p v-if="text" class="mt-1 max-w-sm text-sm text-ash">{{ text }}</p>
    <div v-if="$slots.default" class="mt-6"><slot /></div>
  </div>
</template>
