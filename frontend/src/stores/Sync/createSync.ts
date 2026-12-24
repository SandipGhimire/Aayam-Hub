import { isAxiosError } from "axios";
import { computed, ref } from "vue";

import { errorMessage } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

const AFTER_CHANGE_MS = 2_000;
const RETRY_MS = [5_000, 30_000, 300_000];

export type SyncStatus = "synced" | "syncing" | "waiting" | "offline" | "problem" | "signIn";

/** No answer, an ended session, too many requests or a server fault. The change itself is fine. */
export function isTemporary(error: unknown): boolean {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  return status === undefined || status === 401 || status === 408 || status === 429 || status >= 500;
}

interface SyncSource {
  /** Whether there is a user whose lists can be synced. */
  canSync: () => boolean;
  /** Changes that are not on the server, refused ones included. */
  pendingCount: () => number;
  problemCount: () => number;
  /**
   * Sends the oldest change, and resolves to `false` when there was none. Throws when the sync should stop and
   * try later. After waiting for the server, it may only touch the lists while `isCurrent()`.
   */
  sendNext: (isCurrent: () => boolean) => Promise<boolean>;
  download: (isCurrent: () => boolean) => Promise<void>;
}

/** When a module syncs, tries again and reports what happened. Sends waiting changes first, then downloads. */
export function createSync(source: SyncSource) {
  const auth = useAuthStore();
  const toast = useToastStore();

  const isSyncing = ref(false);
  /** Why the last sync stopped. */
  const failure = ref("");

  let running: Promise<void> | null = null;
  let shouldRepeat = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Goes up when the lists are cleared, so that a sync still running stops touching them. */
  let session = 0;

  const status = computed<SyncStatus>(() => {
    if (auth.needsSignIn) return "signIn";
    if (isSyncing.value) return "syncing";
    if (source.problemCount() > 0) return "problem";
    if (failure.value) return "offline";
    return source.pendingCount() > 0 ? "waiting" : "synced";
  });

  /** Syncs now. A call during a sync starts another one after it. */
  function sync(): Promise<void> {
    if (running) {
      shouldRepeat = true;
      return running;
    }
    clearTimeout(timer);
    running = run().finally(() => {
      running = null;
      if (!shouldRepeat) return;
      shouldRepeat = false;
      void sync();
    });
    return running;
  }

  /** Syncs because the user asked for it, so a failure is reported. */
  async function refresh(): Promise<void> {
    await sync();
    if (failure.value) toast.show(failure.value);
  }

  function schedule(delay = AFTER_CHANGE_MS): void {
    clearTimeout(timer);
    timer = setTimeout(sync, delay);
  }

  /** Stops touching the lists: they are being cleared. */
  function stop(): void {
    session++;
    clearTimeout(timer);
    isSyncing.value = false;
    failure.value = "";
    failures = 0;
  }

  async function run(): Promise<void> {
    if (!source.canSync() || auth.needsSignIn) return;
    const started = session;
    const isCurrent = () => session === started;

    isSyncing.value = true;
    try {
      while (await source.sendNext(isCurrent)) {
        if (!isCurrent()) return;
      }
      await source.download(isCurrent);
      if (!isCurrent()) return;
      failure.value = "";
      failures = 0;
    } catch (error) {
      if (!isCurrent()) return;
      failure.value = errorMessage(error);
      if (!auth.needsSignIn) schedule(RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
    } finally {
      if (isCurrent()) isSyncing.value = false;
    }
  }

  return { status, failure, sync, refresh, schedule, stop };
}
