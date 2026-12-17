import { SecureStorage } from "@wefterjs/secure-storage";
import { isNative } from "./platform";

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
