import { defineStore } from "pinia";
import { onScopeDispose, watch, type Ref } from "vue";

/** Open sheets and drawers, so that Escape and the phone's back button close the top one. */
export const useOverlayStore = defineStore("overlay", () => {
  const stack: Array<() => void> = [];

  function add(close: () => void): void {
    stack.push(close);
  }

  function remove(close: () => void): void {
    const index = stack.indexOf(close);
    if (index !== -1) stack.splice(index, 1);
  }

  /** Returns `false` when nothing was open. */
  function closeTop(): boolean {
    const close = stack.at(-1);
    close?.();
    return close !== undefined;
  }

  const hasOpen = () => stack.length > 0;

  return { add, remove, closeTop, hasOpen };
});

/** Registers the calling component's overlay for as long as it is open. */
export function useOverlay(isOpen: Ref<boolean>, close: () => void): void {
  const overlays = useOverlayStore();
  watch(isOpen, (open) => (open ? overlays.add(close) : overlays.remove(close)), { immediate: true });
  onScopeDispose(() => overlays.remove(close));
}
