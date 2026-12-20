import { Secret } from "otpauth";
import { concatBytes, fromBase64, toBase64 } from "@/core/utils/bytes.util";
import { MAX_NAME_LENGTH, OtpError, readOtpDetails } from "@/core/lib/otp";
import type { Algorithm, Digits, OtpDetails } from "@/core/types/authenticator/authenticator.type";

const PREFIX = "otpauth-migration://offline";
const TOTP = 2;
const ACCOUNTS_PER_CODE = 10;

/** Indexed by the numbers Google uses. 0 means the usual value. */
const ALGORITHMS: readonly (Algorithm | undefined)[] = ["SHA1", "SHA1", "SHA256", "SHA512"];
const DIGITS: readonly (Digits | undefined)[] = [6, 6, 8];

/** Google's format can't say how long a code is valid, and assumes this. */
export const GOOGLE_PERIOD = 30;

/** One of the QR codes an export was split into. */
export interface GoogleExportPart {
  batchId: number;
  index: number;
  count: number;
  accounts: OtpDetails[];
  /** Accounts of a kind this app does not support. */
  skipped: number;
}

export const isGoogleExport = (raw: string) => raw.trim().toLowerCase().startsWith("otpauth-migration:");

function toDetails(account: MigrationAccount): OtpDetails | null {
  const algorithm = ALGORITHMS[account.algorithm];
  const digits = DIGITS[account.digits];
  if (account.type !== TOTP || account.secret.length === 0 || !algorithm || !digits) return null;

  // The name is often "Issuer:username", with or without the issuer field.
  const label = account.name.trim();
  const colon = label.indexOf(":");
  const issuer = account.issuer.trim() || (colon > 0 ? label.slice(0, colon).trim() : "");
  let username = issuer && label.startsWith(`${issuer}:`) ? label.slice(issuer.length + 1).trim() : label;
  // Without a username, the service's name is all there is.
  if (username === issuer) username = "";

  return readOtpDetails({
    name: (issuer || username || "Unknown").slice(0, MAX_NAME_LENGTH),
    username: issuer ? username.slice(0, MAX_NAME_LENGTH) : "",
    secret: new Secret({ buffer: Uint8Array.from(account.secret).buffer }).base32,
    algorithm,
    digits,
    period: GOOGLE_PERIOD,
  });
}

/** Reads a QR code made by "Transfer accounts" in Google Authenticator. */
export function parseGoogleExport(raw: string): GoogleExportPart {
  if (!isGoogleExport(raw)) throw new OtpError("This QR code is not a Google Authenticator export.");

  let payload;
  try {
    // A "+" that was not escaped is read as a space.
    const data = new URL(raw.trim()).searchParams.get("data") ?? "";
    payload = decodeMigration(fromBase64(data.replace(/ /g, "+")));
  } catch {
    throw new OtpError("This Google Authenticator code is damaged. Try scanning it again.");
  }
  if (payload.accounts.length === 0) throw new OtpError("This Google Authenticator code has no accounts.");

  const accounts = payload.accounts.map(toDetails).filter((account) => account !== null);
  const count = Math.max(payload.batchSize, 1);
  return {
    batchId: payload.batchId,
    index: Math.min(Math.max(payload.batchIndex, 0), count - 1),
    count,
    accounts,
    skipped: payload.accounts.length - accounts.length,
  };
}

/** The links to show as QR codes for Google Authenticator to scan, with up to 10 accounts each. */
export function buildGoogleExport(accounts: OtpDetails[]): string[] {
  const batchSize = Math.ceil(accounts.length / ACCOUNTS_PER_CODE);
  const batchId = crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1;

  return Array.from({ length: batchSize }, (_, batchIndex) => {
    const part = accounts.slice(batchIndex * ACCOUNTS_PER_CODE, (batchIndex + 1) * ACCOUNTS_PER_CODE);
    const bytes = encodeMigration({
      accounts: part.map((account) => ({
        secret: Secret.fromBase32(account.secret).bytes,
        name: account.username ? `${account.name}:${account.username}` : account.name,
        issuer: account.name,
        algorithm: ALGORITHMS.lastIndexOf(account.algorithm),
        digits: DIGITS.lastIndexOf(account.digits),
        type: TOTP,
      })),
      batchSize,
      batchIndex,
      batchId,
    });
    return `${PREFIX}?data=${encodeURIComponent(toBase64(bytes))}`;
  });
}

// ---- The binary format inside the links

/*
 * Reads and writes the Protocol Buffers message in Google Authenticator's export codes. The usual library builds
 * functions from text, which the security policy of the built app blocks.
 */

/** Field numbers of `MigrationPayload` and its `OtpParameters`. */
const PAYLOAD = { accounts: 1, version: 2, batchSize: 3, batchIndex: 4, batchId: 5 };
const ACCOUNT = { secret: 1, name: 2, issuer: 3, algorithm: 4, digits: 5, type: 6 };

const VARINT = 0;
const FIXED64 = 1;
const BYTES = 2;
const FIXED32 = 5;

export interface MigrationAccount {
  secret: Uint8Array;
  name: string;
  issuer: string;
  /** 0 not set, 1 SHA1, 2 SHA256, 3 SHA512, 4 MD5. */
  algorithm: number;
  /** 0 not set, 1 six digits, 2 eight digits. */
  digits: number;
  /** 0 not set, 1 HOTP, 2 TOTP. */
  type: number;
}

export interface MigrationPayload {
  accounts: MigrationAccount[];
  batchSize: number;
  batchIndex: number;
  batchId: number;
}

type Field = { number: number; value: number | Uint8Array };

function* readFields(bytes: Uint8Array): Generator<Field> {
  let offset = 0;

  const take = (length: number) => {
    if (offset + length > bytes.length) throw new Error("The message ends too early.");
    return bytes.subarray(offset, (offset += length));
  };
  const readVarint = () => {
    let result = 0n;
    for (let shift = 0n; shift < 70n; shift += 7n) {
      const byte = take(1)[0]!;
      result |= BigInt(byte & 0x7f) << shift;
      // All numbers in this message are 32 bits. Google sends negative batch ids.
      if (byte < 0x80) return Number(BigInt.asIntN(32, result));
    }
    throw new Error("A number is too long.");
  };

  while (offset < bytes.length) {
    const tag = readVarint();
    const number = tag >>> 3;
    const wireType = tag & 7;
    if (wireType === VARINT) yield { number, value: readVarint() };
    else if (wireType === BYTES) {
      const length = readVarint();
      if (length < 0) throw new Error("A length is negative.");
      yield { number, value: take(length) };
    } else if (wireType === FIXED64) take(8);
    else if (wireType === FIXED32) take(4);
    else throw new Error(`Unknown wire type ${wireType}.`);
  }
}

const asNumber = (value: Field["value"]) => (typeof value === "number" ? value : 0);
const asBytes = (value: Field["value"]) => (typeof value === "number" ? new Uint8Array() : value);
const asText = (value: Field["value"]) => new TextDecoder().decode(asBytes(value));

function decodeAccount(bytes: Uint8Array): MigrationAccount {
  const account: MigrationAccount = { secret: new Uint8Array(), name: "", issuer: "", algorithm: 0, digits: 0, type: 0 };
  for (const { number, value } of readFields(bytes)) {
    if (number === ACCOUNT.secret) account.secret = asBytes(value);
    else if (number === ACCOUNT.name) account.name = asText(value);
    else if (number === ACCOUNT.issuer) account.issuer = asText(value);
    else if (number === ACCOUNT.algorithm) account.algorithm = asNumber(value);
    else if (number === ACCOUNT.digits) account.digits = asNumber(value);
    else if (number === ACCOUNT.type) account.type = asNumber(value);
  }
  return account;
}

/** Throws when the bytes are not a valid message. */
export function decodeMigration(bytes: Uint8Array): MigrationPayload {
  const payload: MigrationPayload = { accounts: [], batchSize: 1, batchIndex: 0, batchId: 0 };
  for (const { number, value } of readFields(bytes)) {
    if (number === PAYLOAD.accounts) payload.accounts.push(decodeAccount(asBytes(value)));
    else if (number === PAYLOAD.batchSize) payload.batchSize = asNumber(value);
    else if (number === PAYLOAD.batchIndex) payload.batchIndex = asNumber(value);
    else if (number === PAYLOAD.batchId) payload.batchId = asNumber(value);
  }
  return payload;
}

/** Writes a number from 0 up to 2^31. */
function varint(value: number): Uint8Array {
  const bytes = [];
  for (; value > 0x7f; value >>>= 7) bytes.push((value & 0x7f) | 0x80);
  return Uint8Array.from([...bytes, value]);
}

const numberField = (number: number, value: number) => concatBytes(varint((number << 3) | VARINT), varint(value));
const bytesField = (number: number, value: Uint8Array) =>
  concatBytes(varint((number << 3) | BYTES), varint(value.length), value);
const textField = (number: number, value: string) => bytesField(number, new TextEncoder().encode(value));

const encodeAccount = (account: MigrationAccount) =>
  concatBytes(
    bytesField(ACCOUNT.secret, account.secret),
    textField(ACCOUNT.name, account.name),
    textField(ACCOUNT.issuer, account.issuer),
    numberField(ACCOUNT.algorithm, account.algorithm),
    numberField(ACCOUNT.digits, account.digits),
    numberField(ACCOUNT.type, account.type),
  );

export function encodeMigration({ accounts, batchSize, batchIndex, batchId }: MigrationPayload): Uint8Array {
  return concatBytes(
    ...accounts.map((account) => bytesField(PAYLOAD.accounts, encodeAccount(account))),
    numberField(PAYLOAD.version, 1),
    numberField(PAYLOAD.batchSize, batchSize),
    numberField(PAYLOAD.batchIndex, batchIndex),
    numberField(PAYLOAD.batchId, batchId),
  );
}
