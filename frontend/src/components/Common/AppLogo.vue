<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 40 });
</script>

<!-- Same drawing as public/favicon.svg. -->
<template>
  <svg :width="size" :height="size" viewBox="0 0 512 512" class="shrink-0" aria-hidden="true">
    <rect width="512" height="512" rx="116" class="fill-surface" />
    <path
      d="M158 368V148L354 364V222"
      class="fill-none stroke-signal"
      stroke-width="56"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <circle cx="354" cy="148" r="28" class="fill-paper" />
  </svg>
</template>
