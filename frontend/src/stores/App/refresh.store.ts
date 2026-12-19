import { defineStore } from "pinia";
import { onScopeDispose, shallowRef } from "vue";

type Refresh = () => Promise<unknown>;

/** What pulling the current page down does. */
export const useRefreshStore = defineStore("refresh", () => {
  const refresh = shallowRef<Refresh | null>(null);
  return { refresh };
});

/** Lets the user pull the calling page down to reload it. Pages without this can't be pulled. */
export function useRefresh(refresh: Refresh): void {
  const store = useRefreshStore();
  store.refresh = refresh;
  onScopeDispose(() => {
    // The next page may have set its own already.
    if (store.refresh === refresh) store.refresh = null;
  });
}
