<script setup lang="ts">
import { nextTick, useId, useTemplateRef, watch } from "vue";
import { useOverlay } from "@/stores/App/overlay.store";

defineProps<{ title: string }>();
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
        class="panel pb-safe-6 relative max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-panel px-6 pt-6 outline-none sm:max-w-md sm:rounded-2xl"
      >
        <h2 :id="titleId" class="text-lg font-semibold">{{ title }}</h2>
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
