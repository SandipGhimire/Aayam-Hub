<script setup lang="ts">
defineProps<{ title?: string }>();
</script>

<!-- A bordered block of rows, with an optional heading above it. -->
<template>
  <section>
    <h2 v-if="title" class="mb-2.5 text-sm font-semibold text-ash">{{ title }}</h2>
    <div class="divide-y divide-line rounded-xl border border-line bg-panel">
      <slot />
    </div>
  </section>
</template>
