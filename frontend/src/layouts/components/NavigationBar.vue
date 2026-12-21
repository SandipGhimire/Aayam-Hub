<script setup lang="ts">
import { bottomBarItems, isInModule } from "@/core/app/navItems";
</script>

<template>
  <nav aria-label="Bottom" class="pb-safe-1 sticky bottom-0 z-30 flex border-t border-line bg-panel pt-1">
    <RouterLink
      v-for="item in bottomBarItems"
      :key="item.name"
      :to="{ name: item.name }"
      class="flex min-h-13 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-ash transition-colors"
      :class="{ 'text-signal!': isInModule(item, $route.name) }"
    >
      <component :is="item.icon" :size="21" />
      {{ item.label }}
    </RouterLink>
  </nav>
</template>
