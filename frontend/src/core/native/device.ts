import { App } from "@wefterjs/app";
import { Clipboard } from "@wefterjs/clipboard";
import { Haptics } from "@wefterjs/haptics";
import { Network } from "@wefterjs/network";
import { Scanner } from "@wefterjs/scanner";
import { WefterBridgeError } from "@wefterjs/core";

import { APP_CONFIG } from "@/core/app/config";
import { isNative } from "./platform";
import { withoutAutoLock } from "./security";

// ---- Links, clipboard and vibration

/** Opens a link outside the app: in the phone's browser, or in a new tab. */
export async function openLink(url: string): Promise<void> {
  if (isNative) await App.openUrl(url);
  else window.open(url, "_blank", "noopener");
}

export async function copyText(text: string): Promise<void> {
  if (isNative) await Clipboard.write({ string: text });
  else await navigator.clipboard.writeText(text);
}

/** A short vibration on the phone. */
export function vibrate(): void {
  // Some phones can't, or have it turned off.
  if (isNative) Haptics.impact({ style: "light" }).catch(() => {});
}

// ---- Files

/** Saves a file to the downloads. The phone app handles the same link as a browser does. */
export function saveFile(name: string, bytes: Uint8Array<ArrayBuffer>): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // The download reads the link after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Lets the user choose a file. Returns `null` when they cancel. */
export function pickFile(accept?: string): Promise<File | null> {
  return withoutAutoLock(
    () =>
      new Promise((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        if (accept) input.accept = accept;
        input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
        input.addEventListener("cancel", () => resolve(null));
        input.click();
      }),
  );
}

// ---- Camera

const PERMISSION_MESSAGE = `Allow ${APP_CONFIG.name} to use the camera in your phone's settings, then try again.`;

const isPermissionProblem = (text: string) => /permission|denied/i.test(text);

function scan(prompt: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const finish = (settle: () => void) => {
      scanned.remove();
      cancelled.remove();
      settle();
    };
    const fail = (reason: string) =>
      finish(() =>
        reject(new Error(isPermissionProblem(reason) ? PERMISSION_MESSAGE : "The camera could not be used. Try again.")),
      );

    const scanned = Scanner.onCodeScanned(({ data }) => finish(() => resolve(data)));
    const cancelled = Scanner.onCancelled(({ reason }) => {
      if (["user_cancelled", "stopped_by_app", "timeout"].includes(reason)) finish(() => resolve(null));
      else fail(reason);
    });
    Scanner.scan({ prompt }).catch((error: unknown) =>
      fail(error instanceof WefterBridgeError ? `${error.code} ${error.message}` : String(error)),
    );
  });
}

/** Opens the scanner and returns the text of a QR code, or `null` when it was closed. */
export const scanQr = (prompt: string) => withoutAutoLock(() => scan(prompt));

// ---- Network

/** Calls `callback` when the internet connection returns. */
export function onOnline(callback: () => void): void {
  if (isNative) Network.onStatusChange(({ connected }) => connected && callback());
  else window.addEventListener("online", callback);
}
