<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "auto" | "light" | "dark";
      size?: "normal" | "compact" | "flexible";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error("Turnstile failed to initialize."));
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("Could not load Cloudflare Turnstile."));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

const siteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim();
const token = defineModel<string>({ default: "" });

const container = ref<HTMLElement | null>(null);
const loadError = ref("");
let widgetId: string | null = null;

onMounted(async () => {
  if (!siteKey || !container.value) return;
  try {
    const api = await loadTurnstile();
    if (!container.value) return;
    widgetId = api.render(container.value, {
      sitekey: siteKey,
      theme: "dark",
      size: "flexible",
      callback: (value) => {
        loadError.value = "";
        token.value = value;
      },
      "expired-callback": () => {
        token.value = "";
      },
      "error-callback": () => {
        token.value = "";
        loadError.value = "Verification failed. Please retry.";
      },
    });
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "Could not load verification.";
  }
});

onUnmounted(() => {
  if (widgetId && window.turnstile) {
    window.turnstile.remove(widgetId);
    widgetId = null;
  }
});

function reset(): void {
  token.value = "";
  if (widgetId && window.turnstile) {
    window.turnstile.reset(widgetId);
  }
}

defineExpose({ reset, isEnabled: Boolean(siteKey) });
</script>

<template>
  <div v-if="siteKey" class="space-y-1.5">
    <div ref="container" class="min-h-[65px]" />
    <p v-if="loadError" class="text-xs text-danger">{{ loadError }}</p>
  </div>
</template>
