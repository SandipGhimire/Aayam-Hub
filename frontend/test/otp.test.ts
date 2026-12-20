import { Secret } from "otpauth";
import { describe, expect, it } from "vitest";

import { codeAt, formatCode, OtpInputError, parseOtpAuthUri, readOtpDetails } from "@/core/lib/otp";
import type { Algorithm } from "@/core/types/authenticator/authenticator.type";

const base32 = (text: string) => Secret.fromUTF8(text).base32;

describe("codeAt", () => {
  // The official test values of RFC 6238, appendix B.
  const secrets: Record<Algorithm, string> = {
    SHA1: base32("12345678901234567890"),
    SHA256: base32("12345678901234567890123456789012"),
    SHA512: base32("1234567890123456789012345678901234567890123456789012345678901234"),
  };
  it.each<[number, Algorithm, string]>([
    [59, "SHA1", "94287082"],
    [59, "SHA256", "46119246"],
    [59, "SHA512", "90693936"],
    [1111111109, "SHA1", "07081804"],
    [1111111109, "SHA256", "68084774"],
    [1111111109, "SHA512", "25091201"],
    [20000000000, "SHA1", "65353130"],
    [20000000000, "SHA256", "77737706"],
    [20000000000, "SHA512", "47863826"],
  ])("at %i seconds with %s", (seconds, algorithm, code) => {
    const details = { name: "x", username: "", secret: secrets[algorithm], algorithm, digits: 8 as const, period: 30 };
    expect(codeAt(details, seconds * 1000)).toBe(code);
  });

  it("is shown in two halves", () => {
    expect(formatCode("123456")).toBe("123 456");
    expect(formatCode("12345678")).toBe("1234 5678");
  });
});

describe("readOtpDetails", () => {
  it("tidies the secret and fills in the usual settings", () => {
    expect(readOtpDetails({ name: " GitHub ", secret: "jbsw y3dp-ehpk 3pxp==" })).toEqual({
      name: "GitHub",
      username: "",
      secret: "JBSWY3DPEHPK3PXP",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
    });
  });

  it("reports every wrong field", () => {
    const read = () => readOtpDetails({ name: "", secret: "0189", algorithm: "MD5", digits: 7, period: NaN });
    expect(read).toThrow(OtpInputError);
    try {
      read();
    } catch (error) {
      expect(Object.keys((error as OtpInputError).errors)).toEqual(["name", "secret", "algorithm", "digits", "period"]);
    }
  });
});

describe("parseOtpAuthUri", () => {
  it("reads issuer, username and settings", () => {
    const uri =
      "otpauth://totp/GitHub:demo%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&algorithm=SHA256&digits=8&period=60";
    expect(parseOtpAuthUri(uri)).toEqual({
      name: "GitHub",
      username: "demo@example.com",
      secret: "JBSWY3DPEHPK3PXP",
      algorithm: "SHA256",
      digits: 8,
      period: 60,
    });
  });

  it("accepts a secret with spaces and a label without issuer", () => {
    const details = parseOtpAuthUri("otpauth://totp/My%20server?secret=jbsw%20y3dp+ehpk-3pxp");
    expect(details).toMatchObject({ name: "My server", username: "", secret: "JBSWY3DPEHPK3PXP" });
  });

  it.each([
    ["https://example.com", "not a 2FA"],
    ["otpauth://hotp/A:b?secret=JBSWY3DPEHPK3PXP&counter=1", "counter-based"],
    ["otpauth://totp/A:b", "damaged"],
  ])("refuses %s", (uri, message) => {
    expect(() => parseOtpAuthUri(uri)).toThrow(message);
  });
});
