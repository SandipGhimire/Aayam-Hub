import { defineStore } from "pinia";
import { ref } from "vue";

/**
 * Hands a Google Authenticator code scanned under "Add account" to the import page. It holds secrets, so it
 * must not be in the address or the browser history.
 */
export const useTransferStore = defineStore("transfer", () => {
  const scannedCode = ref<string | null>(null);

  /** Returns the code and forgets it. */
  function takeScannedCode(): string | null {
    const code = scannedCode.value;
    scannedCode.value = null;
    return code;
  }

  return { scannedCode, takeScannedCode };
});
