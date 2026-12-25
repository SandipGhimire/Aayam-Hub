<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 40 });
</script>

<!-- Same drawing as public/favicon.svg. -->
<template>
  <svg :width="size" :height="size" viewBox="0 0 512 512" class="shrink-0" aria-hidden="true">
    <rect width="512" height="512" rx="116" class="fill-surface" />
    <g transform="translate(256 256) scale(.92) translate(-256 -256)">
      <polygon
        points="256,88 402,172 402,340 256,424 110,340 110,172"
        class="fill-surface stroke-signal"
        stroke-width="26"
        stroke-linejoin="round"
      />
      <path
        d="M256 256V88M256 256L402 340M256 256L110 340"
        class="fill-none stroke-signal"
        stroke-width="22"
        stroke-linecap="round"
      />
      <circle cx="256" cy="256" r="56" class="fill-surface stroke-signal" stroke-width="20" />
      <circle cx="256" cy="256" r="24" class="fill-paper" />
      <circle cx="256" cy="88" r="16" class="fill-paper" />
      <circle cx="402" cy="340" r="16" class="fill-paper" />
      <circle cx="110" cy="340" r="16" class="fill-paper" />
    </g>
  </svg>
</template>
