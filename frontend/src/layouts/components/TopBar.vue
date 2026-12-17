<script setup lang="ts">
import { Menu } from "@lucide/vue";

defineEmits<{ openMenu: [] }>();
</script>

<!-- The logo and menu button are for phones. From the `lg` width up the sidebar shows both. -->
<template>
  <header class="pt-safe-2 sticky top-0 z-30 border-b border-line bg-ink pb-2">
    <div class="flex h-11 items-center gap-3 pr-2 pl-4 lg:px-8">
      <AppLogo :size="32" class="lg:hidden" />
      <h1 class="min-w-0 flex-1 truncate text-lg font-semibold">{{ $route.meta.title }}</h1>
      <button
        type="button"
        aria-label="Open menu"
        class="flex size-11 items-center justify-center rounded-lg text-ash hover:bg-surface hover:text-paper lg:hidden"
        @click="$emit('openMenu')"
      >
        <Menu :size="22" />
      </button>
    </div>
  </header>
</template>
