import { defineStore } from "pinia";
import { ref, watch } from "vue";

import { APP_CONFIG } from "@/core/app/config";
import { DEFAULT_REMIND_DAYS } from "@/core/lib/subscriptions";
import { kvStore } from "@/core/native/storage";

const STORAGE_KEY = "app.settings";
const DEFAULT_LOCK_MS = 30_000;

export const LOCK_OPTIONS = [
  { value: 0, label: "At once" },
  { value: DEFAULT_LOCK_MS, label: "After 30 seconds" },
  { value: 60_000, label: "After 1 minute" },
  { value: 300_000, label: "After 5 minutes" },
];

interface Settings {
  lockAfterMs: number;
  lastWorkspaceId: string | null;
  remindDays: number;
}

/** Choices for this device. Nothing secret. */
export const useSettingsStore = defineStore("settings", () => {
  /** How long the app may be away before it locks. */
  const lockAfterMs = ref(DEFAULT_LOCK_MS);
  const lastWorkspaceId = ref<string | null>(null);
  /** How many days before a renewal the reminder of a new subscription starts. */
  const remindDays = ref(DEFAULT_REMIND_DAYS);

  /** Loads the saved choices, and saves every change from then on. */
  async function load(): Promise<void> {
    try {
      const saved = await kvStore.get<Partial<Settings>>(STORAGE_KEY);
      if (LOCK_OPTIONS.some(({ value }) => value === saved?.lockAfterMs)) lockAfterMs.value = saved!.lockAfterMs!;
      lastWorkspaceId.value = saved?.lastWorkspaceId ?? null;
      remindDays.value = saved?.remindDays ?? DEFAULT_REMIND_DAYS;
    } catch (error) {
      console.warn(`[${APP_CONFIG.name}] Could not read the settings`, error);
    }

    watch([lockAfterMs, lastWorkspaceId, remindDays], () => {
      const settings: Settings = {
        lockAfterMs: lockAfterMs.value,
        lastWorkspaceId: lastWorkspaceId.value,
        remindDays: remindDays.value,
      };
      kvStore.set(STORAGE_KEY, settings).catch((error) => {
        console.warn(`[${APP_CONFIG.name}] Could not save the settings`, error);
      });
    });
  }

  return { lockAfterMs, lastWorkspaceId, remindDays, load };
});
