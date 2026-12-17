<script setup lang="ts">
import { SearchX } from "@lucide/vue";
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center">
    <EmptyState :icon="SearchX" title="Page not found">
      <AppButton @click="$router.replace({ name: 'home' })">Go to Home</AppButton>
    </EmptyState>
  </main>
</template>
