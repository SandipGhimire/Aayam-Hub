<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 40 });
</script>

<!-- Same drawing as public/favicon.svg. -->
<template>
  <svg :width="size" :height="size" viewBox="0 0 512 512" class="shrink-0" aria-hidden="true">
    <rect width="512" height="512" rx="116" class="fill-surface" />
    <g transform="translate(256 256) scale(1.12) translate(-270 -258)">
      <path
        d="M182 416V202a88 88 0 1 1 88 88h-88M182 366h66"
        class="fill-none stroke-signal"
        stroke-width="56"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle cx="270" cy="202" r="26" class="fill-paper" />
    </g>
  </svg>
</template>
