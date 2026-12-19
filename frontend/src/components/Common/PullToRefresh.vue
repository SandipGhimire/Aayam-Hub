<script setup lang="ts">
import { ArrowDown } from "@lucide/vue";
import { computed, ref } from "vue";

import { vibrate } from "@/core/native/device";
import { useOverlayStore } from "@/stores/App/overlay.store";
import { useRefreshStore } from "@/stores/App/refresh.store";

/** How far the circle must come down before letting go reloads the page. */
const TRIGGER = 64;
const MAX = 96;
/** The circle moves slower than the finger, which feels like pulling against something. */
const RESISTANCE = 0.45;
/** Movement before it is clear whether the finger goes down, up or sideways. */
const SLOP = 8;
/** A reload that is over at once would only flicker. */
const MIN_VISIBLE_MS = 600;

const store = useRefreshStore();
const overlays = useOverlayStore();

const distance = ref(0);
const isPulling = ref(false);
const isRefreshing = ref(false);
const isReady = computed(() => distance.value >= TRIGGER);

let start: { x: number; y: number } | null = null;

function onStart({ touches }: TouchEvent): void {
  const canPull = store.refresh && !isRefreshing.value && window.scrollY <= 0 && !overlays.hasOpen();
  start = canPull && touches.length === 1 ? { x: touches[0]!.clientX, y: touches[0]!.clientY } : null;
}

function onMove(event: TouchEvent): void {
  if (!start) return;
  if (event.touches.length > 1) return reset();
  const { clientX, clientY } = event.touches[0]!;
  const down = clientY - start.y;

  if (!isPulling.value) {
    const sideways = Math.abs(clientX - start.x);
    if (Math.max(Math.abs(down), sideways) < SLOP) return;
    if (down <= sideways) return reset();
    isPulling.value = true;
  }

  // Keeps the page from scrolling along.
  if (event.cancelable) event.preventDefault();
  const wasReady = isReady.value;
  distance.value = Math.min(MAX, Math.max(0, down - SLOP) * RESISTANCE);
  if (isReady.value && !wasReady) vibrate();
}

function reset(): void {
  start = null;
  isPulling.value = false;
  distance.value = 0;
}

async function onEnd(): Promise<void> {
  if (!isPulling.value) return;
  const { refresh } = store;
  if (!isReady.value || !refresh) return reset();

  start = null;
  isPulling.value = false;
  isRefreshing.value = true;
  distance.value = TRIGGER;
  try {
    await Promise.all([refresh(), new Promise((resolve) => setTimeout(resolve, MIN_VISIBLE_MS))]);
  } catch (error) {
    console.error("[PersonalApp] Could not refresh the page", error);
  } finally {
    isRefreshing.value = false;
    reset();
  }
}
</script>

<!--
  Pulling the page down with a finger reloads it. Only the circle moves: moving the page itself would also move
  everything in it that is fixed to the screen, such as sheets.
-->
<template>
  <div class="relative" @touchstart.passive="onStart" @touchmove="onMove" @touchend="onEnd" @touchcancel="reset">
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
