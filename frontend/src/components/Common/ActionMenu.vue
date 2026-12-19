<script setup lang="ts">
import { Check, EllipsisVertical } from "@lucide/vue";
import { nextTick, ref, useTemplateRef, type CSSProperties } from "vue";

import type { MenuItem } from "@/core/types/app/menu.type";
import { useOverlay } from "@/stores/App/overlay.store";

/** A class goes to the button. */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{ label: string; items: MenuItem[]; align?: "left" | "right" }>(), {
  align: "right",
});

const GAP = 4;
const EDGE = 8;

const isOpen = ref(false);
const trigger = useTemplateRef("trigger");
const menu = useTemplateRef("menu");
const position = ref<CSSProperties>({});

function close(): void {
  if (!isOpen.value) return;
  isOpen.value = false;
  trigger.value?.focus();
}
useOverlay(isOpen, close);

async function open(): Promise<void> {
  if (!trigger.value) return;
  const button = trigger.value.getBoundingClientRect();
  // Hidden until its size is known, because it opens upwards when there is no room below.
  position.value = { visibility: "hidden" };
  isOpen.value = true;
  await nextTick();
  if (!menu.value) return;

  const { offsetWidth: width, offsetHeight: height } = menu.value;
  const viewport = document.documentElement;
  const left = props.align === "right" ? button.right - width : button.left;
  const fitsBelow = button.bottom + GAP + height <= viewport.clientHeight - EDGE;
  position.value = {
    left: `${Math.max(EDGE, Math.min(left, viewport.clientWidth - width - EDGE))}px`,
    top: `${Math.max(EDGE, fitsBelow ? button.bottom + GAP : button.top - GAP - height)}px`,
  };
  await nextTick();
  (menu.value.querySelector<HTMLElement>("[aria-checked=true]") ?? enabledItems()[0])?.focus();
}

const enabledItems = () => [...(menu.value?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];

function moveFocus(event: KeyboardEvent): void {
  const items = enabledItems();
  const current = items.indexOf(document.activeElement as HTMLElement);
  const targets: Record<string, number> = {
    ArrowDown: (current + 1) % items.length,
    ArrowUp: (current - 1 + items.length) % items.length,
    Home: 0,
    End: items.length - 1,
  };
  const target = targets[event.key];
  if (event.key === "Tab") close();
  if (target === undefined) return;
  event.preventDefault();
  items[target]?.focus();
}

function choose(item: MenuItem): void {
  close();
  item.action();
}
</script>

<!-- A button that opens a list of actions. The default slot replaces the usual three dots. -->
<template>
  <button
    ref="trigger"
    v-bind="$attrs"
    type="button"
    aria-haspopup="menu"
    :aria-expanded="isOpen"
    :aria-label="label"
    class="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ash transition-colors hover:bg-surface hover:text-paper"
    @click="open"
  >
    <slot><EllipsisVertical :size="20" /></slot>
  </button>

  <div v-if="isOpen" class="fixed inset-0 z-40" @click="close" @wheel.prevent @touchmove.prevent>
    <div
      ref="menu"
      role="menu"
      :aria-label="label"
      :style="position"
      class="fixed max-h-[70dvh] max-w-[80vw] min-w-48 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-xl shadow-black/40"
      @click.stop
      @wheel.stop
      @touchmove.stop
      @keydown="moveFocus"
    >
      <button
        v-for="item in items"
        :key="item.label"
        type="button"
        tabindex="-1"
        :role="item.isChecked === undefined ? 'menuitem' : 'menuitemradio'"
        :aria-checked="item.isChecked"
        :disabled="item.isDisabled"
        class="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors hover:bg-line focus:bg-line focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
        :class="{ 'text-danger': item.isDanger }"
        @click="choose(item)"
      >
        <span
          v-if="item.color"
          aria-hidden="true"
          class="mx-1 size-2.5 shrink-0 rounded-full"
          :style="{ backgroundColor: item.color }"
        />
        <component :is="item.icon" v-else-if="item.icon" :size="18" class="shrink-0" />
        <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
        <Check v-if="item.isChecked" :size="16" class="shrink-0 text-signal" />
      </button>
    </div>
  </div>
</template>
