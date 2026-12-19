import { defineStore } from "pinia";
import { ref } from "vue";

const VISIBLE_MS = 2500;

/** One short message at the bottom of the screen. */
export const useToastStore = defineStore("toast", () => {
  const text = ref("");
  let timer: ReturnType<typeof setTimeout> | undefined;

  function show(message: string): void {
    text.value = message;
    clearTimeout(timer);
    timer = setTimeout(() => (text.value = ""), VISIBLE_MS);
  }

  return { text, show };
});
