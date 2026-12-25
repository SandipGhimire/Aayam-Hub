<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

import AppLogo from "@/components/Common/AppLogo.vue";
import { APP_CONFIG } from "@/core/app/config";

const emit = defineEmits<{ done: [] }>();

const isLeaving = ref(false);
const parts = APP_CONFIG.name.split(" ");
const leftWord = parts[0] ?? "Aayam";
const rightWord = parts.slice(1).join(" ") || "Hub";

let leaveTimer: ReturnType<typeof setTimeout> | undefined;
let doneTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  leaveTimer = setTimeout(() => {
    isLeaving.value = true;
  }, 2550);
  doneTimer = setTimeout(() => {
    emit("done");
  }, 3000);
});

onBeforeUnmount(() => {
  clearTimeout(leaveTimer);
  clearTimeout(doneTimer);
});
</script>

<template>
  <div
    class="splash fixed inset-0 z-70 flex flex-col items-center justify-center overflow-hidden bg-ink px-6 select-none"
    :class="{ 'splash-leave': isLeaving }"
    aria-hidden="true"
  >
    <!-- Ambient radial glow -->
    <div class="splash-glow pointer-events-none absolute size-80 rounded-full bg-signal/10 blur-3xl" />

    <!-- Logo drops from top + impact ring -->
    <div class="relative flex items-center justify-center">
      <span class="splash-ring pointer-events-none absolute size-24 rounded-3xl border border-signal/50" />
      <div class="splash-drop">
        <AppLogo :size="88" class="shadow-2xl shadow-signal/20" />
      </div>
    </div>

    <!-- Left & right halves slide in and collide at center -->
    <div class="relative mt-6 flex items-center justify-center gap-2 text-2xl font-bold tracking-wider uppercase">
      <span class="splash-left text-paper">{{ leftWord }}</span>
      <span class="splash-spark h-5 w-0.5 rounded-full bg-signal" />
      <span class="splash-right text-signal">{{ rightWord }}</span>
    </div>

    <!-- Subtitle & 3s progress bar -->
    <p class="splash-sub mt-2.5 text-xs font-medium tracking-[0.22em] text-ash uppercase">
      Control · Finance · Security
    </p>
    <div class="mt-6 h-0.5 w-36 overflow-hidden rounded-full bg-line">
      <div class="splash-bar h-full rounded-full bg-signal" />
    </div>
  </div>
</template>

<style scoped>
.splash {
  transition: opacity 450ms ease, transform 450ms ease;
}

.splash-leave {
  opacity: 0;
  transform: scale(1.03);
}

.splash-glow {
  animation: glow-pulse 2.6s ease-out forwards;
}

.splash-drop {
  animation: drop-in 750ms cubic-bezier(0.22, 1.28, 0.36, 1) forwards;
}

.splash-ring {
  opacity: 0;
  animation: impact-ring 800ms ease-out 520ms forwards;
}

.splash-left {
  opacity: 0;
  animation: collide-left 650ms cubic-bezier(0.16, 1, 0.3, 1) 650ms forwards;
}

.splash-right {
  opacity: 0;
  animation: collide-right 650ms cubic-bezier(0.16, 1, 0.3, 1) 650ms forwards;
}

.splash-spark {
  opacity: 0;
  transform: scaleY(0);
  animation: spark-hit 550ms ease-out 1120ms forwards;
}

.splash-sub {
  opacity: 0;
  animation: fade-up 500ms ease-out 1350ms forwards;
}

.splash-bar {
  transform-origin: left;
  transform: scaleX(0);
  animation: bar-fill 2450ms cubic-bezier(0.4, 0, 0.2, 1) 150ms forwards;
}

@keyframes drop-in {
  0% {
    opacity: 0;
    transform: translateY(-160px) scale(0.72);
  }
  65% {
    opacity: 1;
    transform: translateY(10px) scale(1.05);
  }
  82% {
    transform: translateY(-4px) scale(0.98);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes impact-ring {
  0% {
    opacity: 0.7;
    transform: scale(0.85);
  }
  100% {
    opacity: 0;
    transform: scale(1.9);
  }
}

@keyframes collide-left {
  0% {
    opacity: 0;
    transform: translateX(-110px);
  }
  75% {
    opacity: 1;
    transform: translateX(6px);
  }
  100% {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes collide-right {
  0% {
    opacity: 0;
    transform: translateX(110px);
  }
  75% {
    opacity: 1;
    transform: translateX(-6px);
  }
  100% {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes spark-hit {
  0% {
    opacity: 0;
    transform: scaleY(0);
  }
  35% {
    opacity: 1;
    transform: scaleY(1.35);
  }
  100% {
    opacity: 0.6;
    transform: scaleY(0.85);
  }
}

@keyframes fade-up {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes glow-pulse {
  0% {
    opacity: 0.2;
    transform: scale(0.7);
  }
  50% {
    opacity: 0.9;
    transform: scale(1.08);
  }
  100% {
    opacity: 0.5;
    transform: scale(1);
  }
}

@keyframes bar-fill {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}
</style>
