import { Biometric } from "@wefterjs/biometric";
import { isNative } from "./platform";

/** Whether this device can check who is holding it. The device PIN counts too. */
export async function isBiometricAvailable(): Promise<boolean> {
  if (!isNative) return false;
  try {
    return (await Biometric.isAvailable({ allowDeviceCredential: true })).available;
  } catch (error) {
    console.warn("[PersonalApp] Could not check for biometrics", error);
    return false;
  }
}

/** Shows the system prompt. Resolves to `false` when it is cancelled or fails. */
export async function requestBiometric(title: string, subtitle?: string): Promise<boolean> {
  if (!isNative) return false;
  try {
    return (await Biometric.authenticate({ title, subtitle, allowDeviceCredential: true })).success;
  } catch {
    return false;
  }
}
