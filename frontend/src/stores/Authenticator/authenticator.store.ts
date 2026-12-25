import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";

import { APP_CONFIG } from "@/core/app/config";
import { isSessionRemembered } from "@/core/app/jwt";
import { applyChange, loadVault, saveVault, targetOf } from "@/core/lib/vault";
import { isSameOtp, OtpError, readOtpDetails } from "@/core/lib/otp";
import { isNative } from "@/core/native/platform";
import { newId } from "@/core/utils/id.util";
import type {
  Account,
  AccountChanges,
  AuthenticatorData,
  Change,
  ImportSummary,
  OtpDetails,
  PendingChange,
  WorkspaceInput,
} from "@/core/types/authenticator/authenticator.type";
import { useSettingsStore } from "@/stores/App/settings.store";
import { useToastStore } from "@/stores/App/toast.store";

const EMPTY: AuthenticatorData = { workspaces: [], accounts: [] };

const byPinnedThenName = (a: Account, b: Account) =>
  Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name) || a.username.localeCompare(b.username);

/**
 * Workspaces and accounts, and every change to them. A change shows at once, is saved on the phone, and waits in
 * `pending` until `sync.store.ts` has sent it.
 */
export const useAuthenticatorStore = defineStore("authenticator", () => {
  const settings = useSettingsStore();
  const toast = useToastStore();

  const userId = ref<string | null>(null);
  const data = shallowRef<AuthenticatorData>(EMPTY);
  const pending = shallowRef<PendingChange[]>([]);
  /** Whether the lists are known, from the vault or the server. Until then they are only empty. */
  const isReady = ref(false);
  /** Goes up with every change the user makes. */
  const revision = ref(0);

  const workspaces = computed(() => data.value.workspaces);
  const activeWorkspace = computed(
    () => workspaces.value.find(({ id }) => id === settings.lastWorkspaceId) ?? workspaces.value[0] ?? null,
  );
  const accounts = computed(() => accountsIn(activeWorkspace.value?.id));
  /** Changes the server refused. */
  const problems = computed(() => pending.value.filter(({ error }) => error !== undefined));

  function accountsIn(workspaceId: string | undefined): Account[] {
    return data.value.accounts.filter((account) => account.workspaceId === workspaceId).sort(byPinnedThenName);
  }

  /** Loads what the phone has saved for this user. */
  async function load(id: string): Promise<void> {
    clear();
    userId.value = id;
    const vault = keepsVault() ? await loadVault(id) : null;
    // Locked or signed out while loading.
    if (userId.value !== id || !vault || isReady.value) return;
    data.value = { workspaces: vault.workspaces, accounts: vault.accounts };
    pending.value = vault.pending;
    isReady.value = true;
  }

  /** Removes everything from memory. The saved vault stays. */
  function clear(): void {
    userId.value = null;
    data.value = EMPTY;
    pending.value = [];
    isReady.value = false;
  }

  /** Only a phone that opens without a password needs a copy. Browsers never store secrets. */
  const keepsVault = () => isNative && isSessionRemembered();

  async function save(): Promise<void> {
    if (!userId.value || !isReady.value || !keepsVault()) return;
    try {
      await saveVault({ version: 1, userId: userId.value, ...data.value, pending: pending.value });
    } catch (error) {
      console.error(`[${APP_CONFIG.name}] Could not save the vault`, error);
      toast.show("Could not save on this phone. Stay online until it has synced.");
    }
  }

  async function commit(...changes: Change[]): Promise<void> {
    if (!isReady.value) throw new Error("Your accounts are still loading.");
    data.value = changes.reduce(applyChange, data.value);
    pending.value = [...pending.value, ...changes.map((change) => ({ id: newId(), change }))];
    await save();
    revision.value++;
  }

  // ---- Changes the user makes

  function switchWorkspace(id: string): void {
    settings.lastWorkspaceId = id;
  }

  async function addWorkspace(input: WorkspaceInput): Promise<void> {
    const workspace = { id: newId(), ...input, createdAt: Date.now() };
    await commit({ type: "workspace.add", workspace });
  }

  const updateWorkspace = (workspaceId: string, changes: Partial<WorkspaceInput>) =>
    commit({ type: "workspace.update", workspaceId, changes });

  async function deleteWorkspace(workspaceId: string): Promise<void> {
    if (workspaces.value.length < 2) throw new Error("At least one workspace must remain.");
    await commit({ type: "workspace.delete", workspaceId });
  }

  /**
   * Adds accounts to a workspace, all in one save. Skips invalid ones and those that would make the same codes
   * as an account that is already there.
   */
  async function addAccounts(
    inputs: Partial<Record<keyof OtpDetails, unknown>>[],
    workspaceId = activeWorkspace.value?.id,
  ): Promise<ImportSummary> {
    if (!workspaceId) throw new Error("Your accounts are still loading.");
    const known: OtpDetails[] = accountsIn(workspaceId);
    const summary: ImportSummary = { added: 0, duplicates: 0, invalid: 0 };
    const changes: Change[] = [];

    for (const input of inputs) {
      let details: OtpDetails;
      try {
        details = readOtpDetails(input);
      } catch (error) {
        if (!(error instanceof OtpError)) throw error;
        summary.invalid++;
        continue;
      }
      if (known.some((account) => isSameOtp(account, details))) {
        summary.duplicates++;
        continue;
      }
      known.push(details);
      const account = { ...details, id: newId(), workspaceId, pinned: false, createdAt: Date.now() };
      changes.push({ type: "account.add", account });
      summary.added++;
    }

    if (changes.length > 0) await commit(...changes);
    return summary;
  }

  const updateAccount = (accountId: string, changes: AccountChanges) =>
    commit({ type: "account.update", accountId, changes });

  const deleteAccount = (accountId: string) => commit({ type: "account.delete", accountId });

  // ---- Used by the sync

  /** The oldest change to send. Skips refused ones, and later changes to the same thing. */
  function nextPending(): PendingChange | undefined {
    const blocked = new Set(problems.value.map(({ change }) => targetOf(change)));
    return pending.value.find(({ change }) => !blocked.has(targetOf(change)));
  }

  /** The server has this change, or it no longer matters. */
  async function settle(id: string): Promise<void> {
    pending.value = pending.value.filter((item) => item.id !== id);
    await save();
  }

  /** Replaces a waiting change, or marks it as refused with `error`. */
  async function amend(id: string, next: Omit<PendingChange, "id">): Promise<void> {
    pending.value = pending.value.map((item) => (item.id === id ? { id, ...next } : item));
    await save();
  }

  /** Takes over the server's lists, with the changes it does not have yet on top. */
  async function replace(server: AuthenticatorData): Promise<void> {
    data.value = pending.value.reduce((lists, { change }) => applyChange(lists, change), server);
    isReady.value = true;
    await save();
  }

  return {
    userId,
    pending,
    problems,
    isReady,
    revision,
    workspaces,
    activeWorkspace,
    accounts,
    accountsIn,
    load,
    clear,
    save,
    switchWorkspace,
    addWorkspace,
    updateWorkspace,
    deleteWorkspace,
    addAccounts,
    updateAccount,
    deleteAccount,
    nextPending,
    settle,
    amend,
    replace,
  };
});
