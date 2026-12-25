<script setup lang="ts">
import { X } from "@lucide/vue";
import { nextTick, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import { APP_CONFIG } from "@/core/app/config";
import { useOverlay } from "@/stores/App/overlay.store";
import SidebarMenu from "./SidebarMenu.vue";

const isOpen = defineModel<boolean>({ required: true });
const drawer = useTemplateRef("drawer");
const route = useRoute();

const close = () => (isOpen.value = false);
useOverlay(isOpen, close);
watch(() => route.fullPath, close);
watch(isOpen, async (open) => {
  await nextTick();
  if (open) drawer.value?.focus();
});
</script>

<!-- Always on the left on wide screens. On phones a drawer from the right, where its button is. -->
<template>
  <aside class="hidden h-full w-64 shrink-0 flex-col border-r border-line bg-panel lg:flex">
    <div class="flex h-15 items-center gap-3 border-b border-line px-5">
      <AppLogo :size="32" />
      <span class="font-semibold">{{ APP_CONFIG.name }}</span>
    </div>
    <SidebarMenu />
  </aside>

  <Transition name="drawer">
    <div v-if="isOpen" class="fixed inset-0 z-40 lg:hidden">
      <div class="absolute inset-0 bg-black/60" @click="close" />
      <aside
        ref="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabindex="-1"
        class="panel relative ml-auto flex h-full w-4/5 max-w-xs flex-col border-l border-line bg-panel outline-none"
      >
        <div class="pt-safe-2 border-b border-line pb-2">
          <div class="flex h-11 items-center gap-3 pr-2 pl-5">
            <AppLogo :size="32" />
            <span class="flex-1 font-semibold">{{ APP_CONFIG.name }}</span>
            <button
              type="button"
              aria-label="Close menu"
              class="flex size-11 items-center justify-center rounded-lg text-ash hover:bg-surface hover:text-paper"
              @click="close"
            >
              <X :size="20" />
            </button>
          </div>
        </div>
        <SidebarMenu />
      </aside>
    </div>
  </Transition>
</template>

<style scoped>
.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 0.2s ease;
}

.drawer-enter-active .panel,
.drawer-leave-active .panel {
  transition: transform 0.2s ease;
}

.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}

.drawer-enter-from .panel,
.drawer-leave-to .panel {
  transform: translateX(100%);
}
</style>
