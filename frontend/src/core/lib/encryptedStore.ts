import { APP_CONFIG } from "@/core/app/config";
import { kvStore, secureStore } from "@/core/native/storage";
import { concatBytes, fromBase64, toBase64 } from "@/core/utils/bytes.util";

const IV_LENGTH = 12;

const importKey = (bytes: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);

/**
 * Encrypted blocks on the phone, all with one key.
 *
 * This is the only code that touches such a key. The Keystore or Keychain protects it, but does not ask for a
 * fingerprint. That comes with the secret methods of the next Biometric plugin and changes only this file and
 * the unlock call.
 */
export function createEncryptedStore(keyName: string) {
  let queue: Promise<unknown> = Promise.resolve();

  /** Runs storage work one at a time, so that an older save can't land after a newer one or after a delete. */
  function inOrder<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }

  async function readKey(): Promise<CryptoKey | null> {
    const stored = await secureStore.get(keyName);
    return stored ? importKey(fromBase64(stored)) : null;
  }

  async function createKey(): Promise<CryptoKey> {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    await secureStore.set(keyName, toBase64(bytes));
    return importKey(bytes);
  }

  /** Call inside `inOrder`. */
  async function write(name: string, json: string): Promise<void> {
    const key = (await readKey()) ?? (await createKey());
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const text = new TextEncoder().encode(json);
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, text));
    await kvStore.set(name, toBase64(concatBytes(iv, encrypted)));
  }

  /** Call inside `inOrder`. `null` when there is none or it can't be decrypted. */
  async function read<T>(name: string): Promise<T | null> {
    try {
      const stored = await kvStore.get<string>(name);
      const key = stored ? await readKey() : null;
      if (!stored || !key) return null;
      const bytes = fromBase64(stored);
      const iv = bytes.slice(0, IV_LENGTH);
      const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, bytes.slice(IV_LENGTH));
      return JSON.parse(new TextDecoder().decode(text)) as T;
    } catch (error) {
      // For example, Android restored the app's data on a new phone, without the key. The server has a copy.
      console.warn(`[${APP_CONFIG.name}] Could not open ${name}`, error);
      return null;
    }
  }

  /** Call inside `inOrder`. Without their key the blocks are unreadable, so it goes first. */
  async function destroy(names: string[]): Promise<void> {
    await secureStore.remove(keyName);
    for (const name of names) await kvStore.remove(name);
  }

  return { inOrder, write, read, destroy };
}
