import { kvStore, secureStore } from "@/core/native/storage";
import type { AuthenticatorData, Change, Vault } from "@/core/types/authenticator/authenticator.type";
import { concatBytes, fromBase64, toBase64 } from "@/core/utils/bytes.util";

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

// ---- Key

/*
 * The only code that touches the vault's key. The Keystore or Keychain protects the key, but does not ask for
 * a fingerprint. That comes with the secret methods of the next Biometric plugin and changes only this part and
 * the unlock call.
 */

const KEY_NAME = "authenticator.vaultKey";

const importKey = (bytes: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);

async function readVaultKey(): Promise<CryptoKey | null> {
  const stored = await secureStore.get(KEY_NAME);
  return stored ? importKey(fromBase64(stored)) : null;
}

async function createVaultKey(): Promise<CryptoKey> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  await secureStore.set(KEY_NAME, toBase64(bytes));
  return importKey(bytes);
}

const removeVaultKey = () => secureStore.remove(KEY_NAME);

// ---- Saving and loading

const VAULT_NAME = "authenticator.vault";
const IV_LENGTH = 12;

let queue: Promise<unknown> = Promise.resolve();

/** Runs storage work one at a time, so that an older save can't land after a newer one or after a delete. */
function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

/** Saves everything as one encrypted block, so that an account and its waiting change are never split. */
export function saveVault(vault: Vault): Promise<void> {
  // Encoded now, because the lists can change before it is this save's turn.
  const text = new TextEncoder().encode(JSON.stringify(vault));
  return inOrder(async () => {
    const key = (await readVaultKey()) ?? (await createVaultKey());
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, text));
    await kvStore.set(VAULT_NAME, toBase64(concatBytes(iv, encrypted)));
  });
}

/** The user's saved vault. `null` when there is none, it can't be decrypted, or it belongs to someone else. */
export function loadVault(userId: string): Promise<Vault | null> {
  return inOrder(async () => {
    try {
      const stored = await kvStore.get<string>(VAULT_NAME);
      const key = stored ? await readVaultKey() : null;
      if (!stored || !key) return null;

      const bytes = fromBase64(stored);
      const iv = bytes.slice(0, IV_LENGTH);
      const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, bytes.slice(IV_LENGTH));
      const vault = JSON.parse(new TextDecoder().decode(text)) as Vault;
      return vault.version === 1 && vault.userId === userId ? vault : null;
    } catch (error) {
      // For example, Android restored the app's data on a new phone, without the key. The server has a copy.
      console.warn("[PersonalApp] Could not open the vault", error);
      return null;
    }
  });
}

/** Deletes the vault. Without its key the block is unreadable, so the key goes first. */
export function deleteVault(): Promise<void> {
  return inOrder(async () => {
    await removeVaultKey();
    await kvStore.remove(VAULT_NAME);
  });
}
