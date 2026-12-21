<script setup lang="ts">
defineProps<{ color: string }>();
</script>

<template>
  <span aria-hidden="true" class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: color }" />
</template>
