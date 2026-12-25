<script setup lang="ts">
import { useId } from "vue";

/** `isEmpty` shows `emptyText` instead of the chart. */
defineProps<{ title: string; isEmpty?: boolean; emptyText?: string }>();
const id = useId();
</script>

<template>
  <section :aria-labelledby="id" class="flex min-w-0 flex-col rounded-xl border border-line bg-panel p-4">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h2 :id="id" class="font-semibold">{{ title }}</h2>
      <slot name="aside" />
    </div>
    <p v-if="isEmpty" class="m-auto py-12 text-center text-sm text-ash">{{ emptyText }}</p>
    <div v-else class="mt-5 flex-1"><slot /></div>
  </section>
</template>
