<script setup lang="ts">
import { ArrowDown } from "@lucide/vue";
import { computed, onScopeDispose, ref } from "vue";

import { APP_CONFIG } from "@/core/app/config";
import { vibrate } from "@/core/native/device";
import { useOverlayStore } from "@/stores/App/overlay.store";
import { useRefreshStore } from "@/stores/App/refresh.store";

/** How far the circle must come down before letting go reloads the page. */
const TRIGGER = 64;
const MAX = 96;
/** The circle moves slower than the finger or mouse, which feels like pulling against something. */
const RESISTANCE = 0.45;
/** Movement before it is clear whether the finger goes down, up or sideways. */
const SLOP = 8;
/** A reload that is over at once would only flicker. */
const MIN_VISIBLE_MS = 600;

/** Where dragging with a mouse already does something else. */
const NOT_DRAGGABLE = "input, textarea, select, label, [role=img]";

/** The element that scrolls. It can only be pulled while it is at its top. */
const props = defineProps<{ scroller: HTMLElement | null }>();

const store = useRefreshStore();
const overlays = useOverlayStore();

const distance = ref(0);
const isPulling = ref(false);
const isRefreshing = ref(false);
const isReady = computed(() => distance.value >= TRIGGER);

let start: { x: number; y: number } | null = null;

const canPull = () =>
  store.refresh !== null && !isRefreshing.value && (props.scroller?.scrollTop ?? 0) <= 0 && !overlays.hasOpen();

/** Returns whether the page is being pulled, so that nothing else should react to the movement. */
function pullTo(x: number, y: number): boolean {
  if (!start) return false;
  const down = y - start.y;
  if (!isPulling.value) {
    const sideways = Math.abs(x - start.x);
    if (Math.max(Math.abs(down), sideways) < SLOP) return false;
    if (down <= sideways) {
      reset();
      return false;
    }
    isPulling.value = true;
  }
  const wasReady = isReady.value;
  distance.value = Math.min(MAX, Math.max(0, down - SLOP) * RESISTANCE);
  if (isReady.value && !wasReady) vibrate();
  return true;
}

function reset(): void {
  start = null;
  isPulling.value = false;
  distance.value = 0;
}

function onTouchStart({ touches }: TouchEvent): void {
  start = canPull() && touches.length === 1 ? { x: touches[0]!.clientX, y: touches[0]!.clientY } : null;
}

function onTouchMove(event: TouchEvent): void {
  if (!start) return;
  if (event.touches.length > 1) return reset();
  const { clientX, clientY } = event.touches[0]!;
  // Keeps the page from scrolling along.
  if (pullTo(clientX, clientY) && event.cancelable) event.preventDefault();
}

// ---- With a mouse. The window hears it, because the mouse can leave the page while its button is down.

function onMouseDown({ button, target, clientX, clientY }: MouseEvent): void {
  const { scroller } = props;
  if (button !== 0 || !scroller || !canPull()) return;
  if (target instanceof Element && target.closest(NOT_DRAGGABLE)) return;
  const isOnScrollbar = clientX - scroller.getBoundingClientRect().left >= scroller.clientWidth;
  if (isOnScrollbar) return;
  start = { x: clientX, y: clientY };
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);
}

function stopListening(): void {
  window.removeEventListener("mousemove", onMouseMove);
  window.removeEventListener("mouseup", onMouseUp);
}

function onMouseMove({ buttons, clientX, clientY }: MouseEvent): void {
  // The button was let go outside the window.
  if (buttons === 0) {
    stopListening();
    return reset();
  }
  // Pulling down over text also selects it.
  if (pullTo(clientX, clientY)) window.getSelection()?.removeAllRanges();
}

function onMouseUp(): void {
  stopListening();
  if (isPulling.value) {
    // Letting go over the button or link where the pull began must not press it.
    const block = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("click", block, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", block, { capture: true }));
  }
  void onEnd();
}

/** A browser would drag a link itself. */
function onDragStart(event: DragEvent): void {
  if (start) event.preventDefault();
}

onScopeDispose(stopListening);

async function onEnd(): Promise<void> {
  if (!isPulling.value) return reset();
  const { refresh } = store;
  if (!isReady.value || !refresh) return reset();

  start = null;
  isPulling.value = false;
  isRefreshing.value = true;
  distance.value = TRIGGER;
  try {
    await Promise.all([refresh(), new Promise((resolve) => setTimeout(resolve, MIN_VISIBLE_MS))]);
  } catch (error) {
    console.error(`[${APP_CONFIG.name}] Could not refresh the page`, error);
  } finally {
    isRefreshing.value = false;
    reset();
  }
}
</script>

<!--
  Pulling the page down with a finger or a mouse reloads it. Only the circle moves: moving the page itself would also move
  everything in it that is fixed to the screen, such as sheets.
-->
<template>
  <div
    class="relative overflow-hidden"
    :class="{ 'cursor-grabbing select-none': isPulling }"
    @touchstart.passive="onTouchStart"
    @touchmove="onTouchMove"
    @touchend="onEnd"
    @touchcancel="reset"
    @mousedown="onMouseDown"
    @dragstart="onDragStart"
  >
    <div
      class="pointer-events-none absolute inset-x-0 -top-12 z-20 flex justify-center"
      :class="{ 'transition-transform duration-200': !isPulling }"
      :style="{ transform: `translateY(${distance}px)` }"
    >
      <span
        v-show="distance > 0"
        class="flex size-10 items-center justify-center rounded-full border border-line bg-surface shadow-lg shadow-black/40"
        :class="isReady ? 'text-signal' : 'text-ash'"
      >
        <Spinner v-if="isRefreshing" :size="20" label="Refreshing" />
        <ArrowDown v-else :size="20" class="transition-transform" :class="{ 'rotate-180': isReady }" />
      </span>
    </div>
    <slot />
  </div>
</template>
