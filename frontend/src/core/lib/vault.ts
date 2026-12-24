import { createEncryptedStore } from "@/core/lib/encryptedStore";
import type { AuthenticatorData, Change, Vault } from "@/core/types/authenticator/authenticator.type";

// ---- Changes

/**
 * The lists with a change made. Used when the user changes something, and again after a download for the
 * changes the server does not have yet. A change that no longer fits, such as an edit of something deleted
 * elsewhere, does nothing.
 */
export function applyChange(data: AuthenticatorData, change: Change): AuthenticatorData {
  const { workspaces, accounts } = data;
  const hasWorkspace = (id: string) => workspaces.some((workspace) => workspace.id === id);

  switch (change.type) {
    case "workspace.add":
      if (hasWorkspace(change.workspace.id)) return data;
      return { workspaces: [...workspaces, change.workspace], accounts };

    case "workspace.update":
      return {
        workspaces: workspaces.map((item) => (item.id === change.workspaceId ? { ...item, ...change.changes } : item)),
        accounts,
      };

    case "workspace.delete": {
      const left = workspaces.filter((item) => item.id !== change.workspaceId);
      // The last workspace stays, as on the server.
      if (left.length === 0) return data;
      return { workspaces: left, accounts: accounts.filter((item) => item.workspaceId !== change.workspaceId) };
    }

    case "account.add": {
      const { account } = change;
      if (accounts.some((item) => item.id === account.id)) return data;
      // Its workspace was deleted elsewhere. A new secret must never be dropped, so it goes into the first one.
      const workspaceId = hasWorkspace(account.workspaceId) ? account.workspaceId : workspaces[0]?.id;
      return { workspaces, accounts: [...accounts, { ...account, workspaceId: workspaceId ?? account.workspaceId }] };
    }

    case "account.update": {
      const { workspaceId, ...changes } = change.changes;
      const move = workspaceId && hasWorkspace(workspaceId) ? { workspaceId } : {};
      return {
        workspaces,
        accounts: accounts.map((item) => (item.id === change.accountId ? { ...item, ...changes, ...move } : item)),
      };
    }

    case "account.delete":
      return { workspaces, accounts: accounts.filter((item) => item.id !== change.accountId) };
  }
}

/** The id of the workspace or account a change is about. */
export function targetOf(change: Change): string {
  if (change.type === "workspace.add") return change.workspace.id;
  if (change.type === "account.add") return change.account.id;
  return "workspaceId" in change ? change.workspaceId : change.accountId;
}

// ---- Saving and loading

const VAULT_NAME = "authenticator.vault";
const store = createEncryptedStore("authenticator.vaultKey");

/** Saves everything as one encrypted block, so that an account and its waiting change are never split. */
export function saveVault(vault: Vault): Promise<void> {
  // Encoded now, because the lists can change before it is this save's turn.
  const json = JSON.stringify(vault);
  return store.inOrder(() => store.write(VAULT_NAME, json));
}

/** The user's saved vault. `null` when there is none, it can't be decrypted, or it belongs to someone else. */
export async function loadVault(userId: string): Promise<Vault | null> {
  const vault = await store.inOrder(() => store.read<Vault>(VAULT_NAME));
  return vault?.version === 1 && vault.userId === userId ? vault : null;
}

export const deleteVault = () => store.inOrder(() => store.destroy([VAULT_NAME]));
