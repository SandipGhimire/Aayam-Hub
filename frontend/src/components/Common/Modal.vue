<script setup lang="ts">
import { X } from "@lucide/vue";
import { nextTick, useId, useTemplateRef, watch } from "vue";

import { useOverlay } from "@/stores/App/overlay.store";

defineProps<{ title: string; wide?: boolean }>();
const isOpen = defineModel<boolean>({ required: true });

const titleId = useId();
const panel = useTemplateRef("panel");

useOverlay(isOpen, () => (isOpen.value = false));

let previousFocus: Element | null = null;
watch(
  isOpen,
  async (open) => {
    if (open) {
      previousFocus = document.activeElement;
      await nextTick();
      panel.value?.focus();
    } else if (previousFocus instanceof HTMLElement) {
      previousFocus.focus();
    }
  },
  { immediate: true },
);
</script>

<!-- A sheet at the bottom on phones, a centred window from the `sm` width up. -->
<template>
  <Transition name="modal">
    <div v-if="isOpen" class="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div class="absolute inset-0 bg-black/60" @click="isOpen = false" />
      <section
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        class="panel pb-safe-6 relative max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-panel px-6 pt-6 outline-none sm:rounded-2xl"
        :class="wide ? 'sm:max-w-3xl' : 'sm:max-w-md'"
      >
        <div class="flex items-start gap-3">
          <h2 :id="titleId" class="min-w-0 flex-1 text-lg font-semibold break-words">{{ title }}</h2>
          <button
            type="button"
            aria-label="Close"
            class="-mt-2 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-lg text-ash hover:bg-surface hover:text-paper"
            @click="isOpen = false"
          >
            <X :size="20" />
          </button>
        </div>
        <slot />
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.2s ease;
}

.modal-enter-active .panel,
.modal-leave-active .panel {
  transition: transform 0.2s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-from .panel,
.modal-leave-to .panel {
  transform: translateY(1.5rem);
}
</style>
