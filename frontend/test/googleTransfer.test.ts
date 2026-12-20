import { describe, expect, it } from "vitest";

import { toBase64 } from "@/core/utils/bytes.util";
import { buildGoogleExport, encodeMigration, parseGoogleExport } from "@/core/lib/googleTransfer";
import { toOtpDetails } from "@/core/lib/otp";
import { account } from "./helpers";

const link = (data: string) => `otpauth-migration://offline?data=${data}`;

const payload = (changes = {}) =>
  toBase64(
    encodeMigration({
      accounts: [
        { secret: Uint8Array.of(0xef, 0xbe, 0xfb, 0xef, 0xbe, 0xfb), name: "GitHub:demo", issuer: "", algorithm: 1, digits: 1, type: 2, ...changes },
      ],
      batchSize: 1,
      batchIndex: 0,
      batchId: 7,
    }),
  );

describe("Google Authenticator exports", () => {
  it("reads back what it writes, 10 accounts per code", () => {
    const accounts = Array.from({ length: 23 }, (_, index) =>
      toOtpDetails(
        account(`Service ${index}`, {
          username: index % 2 ? "demo@example.com" : "",
          algorithm: index % 3 ? "SHA1" : "SHA512",
          digits: index % 4 ? 6 : 8,
        }),
      ),
    );
    const parts = buildGoogleExport(accounts).map(parseGoogleExport);
    expect(parts.map(({ index, count }) => [index, count])).toEqual([[0, 3], [1, 3], [2, 3]]);
    expect(new Set(parts.map(({ batchId }) => batchId)).size).toBe(1);
    expect(parts.flatMap((part) => part.accounts)).toEqual(accounts);
  });

  it("reads the code of another writer", () => {
    // Made by hand from the published format: secret "Hello!\xDE\xAD\xBE\xEF", "alice@google.com", "Example".
    const part = parseGoogleExport(
      link("Ci0KCkhlbGxvId6tvu8SEGFsaWNlQGdvb2dsZS5jb20aB0V4YW1wbGUgASgBMAIQARgBIAAo%2F%2F%2F%2F%2F%2F%2F%2F%2F%2F%2F%2FAQ%3D%3D"),
    );
    expect(part).toMatchObject({ batchId: -1, index: 0, count: 1, skipped: 0 });
    expect(part.accounts).toEqual([
      toOtpDetails(account("Example", { username: "alice@google.com", secret: "JBSWY3DPEHPK3PXP" })),
    ]);
  });

  it("reads a + that was not escaped", () => {
    const data = payload();
    expect(data).toContain("+");
    expect(parseGoogleExport(link(data)).accounts[0]).toMatchObject({ name: "GitHub", username: "demo" });
  });

  it("counts accounts it can't use", () => {
    expect(parseGoogleExport(link(encodeURIComponent(payload({ type: 1 }))))).toMatchObject({ accounts: [], skipped: 1 });
  });

  it.each(["https://example.com", link(""), link("AAAA"), link("%%%")])("refuses %s", (code) => {
    expect(() => parseGoogleExport(code)).toThrow(/Google Authenticator/);
  });
});
