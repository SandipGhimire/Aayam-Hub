import { App } from "@wefterjs/app";
import { isNative } from "./platform";

/** Opens a link outside the app: in the phone's browser, or in a new tab. */
export async function openLink(url: string): Promise<void> {
  if (isNative) await App.openUrl(url);
  else window.open(url, "_blank", "noopener");
}
