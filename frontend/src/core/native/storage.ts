import { SecureStorage } from "@wefterjs/secure-storage";
import { Storage } from "@wefterjs/storage";

import { isNative } from "./platform";

/** Values that are not secret, or are encrypted already. In a browser: `localStorage`. */
export const kvStore = {
  async get<T>(key: string): Promise<T | null> {
    if (isNative) return (await Storage.get<T>({ key })).value;
    const stored = localStorage.getItem(key);
    return stored === null ? null : (JSON.parse(stored) as T);
  },
  async set(key: string, value: unknown): Promise<void> {
    if (isNative) await Storage.set({ key, value });
    else localStorage.setItem(key, JSON.stringify(value));
  },
  async remove(key: string): Promise<void> {
    if (isNative) await Storage.remove({ key });
    else localStorage.removeItem(key);
  },
};

/** Small secrets: the Keystore or Keychain on a phone, `sessionStorage` (until the tab closes) in a browser. */
export const secureStore = {
  async get(key: string): Promise<string | null> {
    if (!isNative) return sessionStorage.getItem(key);
    return (await SecureStorage.get({ key })).value;
  },
  async set(key: string, value: string): Promise<void> {
    if (isNative) await SecureStorage.set({ key, value });
    else sessionStorage.setItem(key, value);
  },
  async remove(key: string): Promise<void> {
    if (isNative) await SecureStorage.remove({ key });
    else sessionStorage.removeItem(key);
  },
};
