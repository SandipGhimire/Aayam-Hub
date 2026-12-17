import { defineStore } from "pinia";
import { computed, ref } from "vue";

/** Named loading states: `start("login")`, `stop("login")`, `isLoading("login")`. */
export const useLoaderStore = defineStore("loader", () => {
  const active = ref(new Set<string>());

  const isAnyLoading = computed(() => active.value.size > 0);
  const isLoading = (key: string) => active.value.has(key);
  const start = (key: string) => active.value.add(key);
  const stop = (key: string) => active.value.delete(key);

  return { isAnyLoading, isLoading, start, stop };
});
