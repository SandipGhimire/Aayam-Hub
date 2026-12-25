import { nextTick, onScopeDispose, type ShallowRef } from "vue";
import { useRouter } from "vue-router";

/** Opens every page at its top, and going back returns to where it was. The router only does that for the window. */
export function usePageScroll(scroller: Readonly<ShallowRef<HTMLElement | null>>): void {
  const router = useRouter();
  /** Vue Router numbers the pages in the browser's history. */
  const pageNumber = () => (history.state as { position?: number } | null)?.position ?? 0;
  const positions = new Map<number, number>();
  let page = pageNumber();
  let isGoingBack = false;

  // Not a `popstate` listener: the router can be done with its own before that one is called.
  const stopListening = router.options.history.listen(() => (isGoingBack = true));

  const stopBefore = router.beforeEach(() => {
    positions.set(page, scroller.value?.scrollTop ?? 0);
  });
  const stopAfter = router.afterEach(async (_to, _from, failure) => {
    const top = isGoingBack ? (positions.get(pageNumber()) ?? 0) : 0;
    isGoingBack = false;
    if (failure) return;
    page = pageNumber();
    await nextTick();
    scroller.value?.scrollTo({ top });
    // So that the keyboard scrolls the page, as it does when the window scrolls.
    if (!(document.activeElement instanceof HTMLInputElement)) scroller.value?.focus({ preventScroll: true });
  });

  onScopeDispose(() => {
    stopListening();
    stopBefore();
    stopAfter();
  });
}
