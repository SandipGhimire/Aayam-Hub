import * as OTPAuth from "otpauth";
import { onScopeDispose, readonly, ref } from "vue";

import type { FieldErrors } from "@/core/types/app/api.type";
import type { Algorithm, Digits, OtpDetails } from "@/core/types/authenticator/authenticator.type";

export const ALGORITHMS: readonly Algorithm[] = ["SHA1", "SHA256", "SHA512"];
export const DIGITS: readonly Digits[] = [6, 8];

/** Same limits as the server, so that nothing saved offline is refused later. */
export const MAX_NAME_LENGTH = 200;
const MAX_SECRET_LENGTH = 1024;
const MAX_PERIOD = 86_400;

/** A QR code or link that can't be used. The message is meant for the user. */
export class OtpError extends Error {}

/** Input that can't be used, with a message per field. */
export class OtpInputError extends OtpError {
  readonly errors: FieldErrors;

  constructor(errors: FieldErrors) {
    super(Object.values(errors)[0]?.[0] ?? "This account can't be used.");
    this.errors = errors;
  }
}

/** Removes the spaces, dashes and padding that services add to make a secret readable. */
const cleanSecret = (secret: string) => secret.replace(/[\s-]/g, "").replace(/=+$/, "").toUpperCase();

/** Checks and tidies account details from a form, a QR code or a backup. */
export function readOtpDetails(input: Partial<Record<keyof OtpDetails, unknown>>): OtpDetails {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const details = {
    name: text(input.name),
    username: text(input.username),
    secret: cleanSecret(text(input.secret)),
    algorithm: input.algorithm ?? "SHA1",
    digits: input.digits ?? 6,
    period: input.period ?? 30,
  };

  const errors: FieldErrors = {};
  if (!details.name) errors.name = ["Enter a name."];
  else if (details.name.length > MAX_NAME_LENGTH) errors.name = [`Use at most ${MAX_NAME_LENGTH} characters.`];
  if (details.username.length > MAX_NAME_LENGTH) errors.username = [`Use at most ${MAX_NAME_LENGTH} characters.`];
  if (!details.secret) errors.secret = ["Enter the secret key."];
  else if (!/^[A-Z2-7]{2,}$/.test(details.secret) || details.secret.length > MAX_SECRET_LENGTH) {
    errors.secret = ["A secret key has only the letters A to Z and the digits 2 to 7."];
  }
  if (!ALGORITHMS.includes(details.algorithm as Algorithm)) errors.algorithm = ["Use SHA1, SHA256 or SHA512."];
  if (!DIGITS.includes(details.digits as Digits)) errors.digits = ["Codes can have 6 or 8 digits."];
  const { period } = details;
  if (typeof period !== "number" || !Number.isInteger(period) || period < 1 || period > MAX_PERIOD) {
    errors.period = [`Enter whole seconds, from 1 to ${MAX_PERIOD}.`];
  }

  if (Object.keys(errors).length > 0) throw new OtpInputError(errors);
  return details as OtpDetails;
}

/** Reads the `otpauth://` link in a 2FA QR code. */
export function parseOtpAuthUri(raw: string): OtpDetails {
  const uri = raw.trim();
  if (!/^otpauth:\/\//i.test(uri)) throw new OtpError("This QR code is not a 2FA setup code.");

  let parsed: OTPAuth.HOTP | OTPAuth.TOTP;
  try {
    // Some services put spaces or dashes in the secret, which the parser refuses.
    parsed = OTPAuth.URI.parse(
      uri.replace(/([?&]secret=)([^&]*)/i, (_, key: string, secret: string) => key + secret.replace(/%20|[+\s-]/g, "")),
    );
  } catch {
    throw new OtpError("This 2FA code is damaged or incomplete.");
  }
  if (!(parsed instanceof OTPAuth.TOTP)) {
    throw new OtpError("This account uses counter-based codes (HOTP), which are not supported.");
  }

  const label = parsed.label.trim();
  return readOtpDetails({
    name: (parsed.issuer || label || "Unknown").slice(0, MAX_NAME_LENGTH),
    username: parsed.issuer ? label.slice(0, MAX_NAME_LENGTH) : "",
    secret: parsed.secret.base32,
    algorithm: parsed.algorithm,
    digits: parsed.digits,
    period: parsed.period,
  });
}

/** The code valid at `time`, in milliseconds. */
export function codeAt({ secret, algorithm, digits, period }: OtpDetails, time: number): string {
  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret), algorithm, digits, period });
  return totp.generate({ timestamp: time });
}

/** "123456" becomes "123 456". */
export function formatCode(code: string): string {
  const half = code.length / 2;
  return `${code.slice(0, half)} ${code.slice(half)}`;
}

/** Whether two accounts make the same codes. */
export function isSameOtp(a: OtpDetails, b: OtpDetails): boolean {
  return a.secret === b.secret && a.algorithm === b.algorithm && a.digits === b.digits && a.period === b.period;
}

/** Only the details, without the id and other fields of a saved account. */
export function toOtpDetails({ name, username, secret, algorithm, digits, period }: OtpDetails): OtpDetails {
  return { name, username, secret, algorithm, digits, period };
}

// ---- Clock

const now = ref(Date.now());
let users = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Ticks on the full second, so that every countdown changes at the same moment. */
function tick(): void {
  now.value = Date.now();
  timer = setTimeout(tick, 1000 - (now.value % 1000));
}

/** The time in milliseconds, updated every second while a component uses it. */
export function useClock() {
  if (users++ === 0) tick();
  onScopeDispose(() => {
    if (--users === 0) clearTimeout(timer);
  });
  return readonly(now);
}
