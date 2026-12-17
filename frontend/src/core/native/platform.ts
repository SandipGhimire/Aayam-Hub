import { isNativeBridgeAvailable } from "@wefterjs/core";

/** Whether the page runs inside the phone app and not in a browser. */
export const isNative = isNativeBridgeAvailable();
