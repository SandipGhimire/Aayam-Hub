<script setup lang="ts">
import { ArrowLeft } from "@lucide/vue";
</script>

<template>
  <RouterLink
    :to="{ name: 'authenticator' }"
    class="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-ash transition-colors hover:text-paper"
  >
    <ArrowLeft :size="18" />
    Back to codes
  </RouterLink>
</template>
