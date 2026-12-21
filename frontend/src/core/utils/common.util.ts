import type { ImportSummary } from "@/core/types/authenticator/authenticator.type";

/** Up to two initials: "Sandip Ghimire" gives "SG". */
export function getNameInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words.at(-1) : ""].map((word) => word?.charAt(0) ?? "").join("").toUpperCase();
}

/** The Gravatar picture of an email address. Only a hash of the address leaves the device. */
export async function gravatarUrl(email: string, size: number): Promise<string> {
  const bytes = new TextEncoder().encode(email.trim().toLowerCase());
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  // `d=404`: an address without a picture gives an error instead of a placeholder.
  return `https://gravatar.com/avatar/${hash}?s=${size}&d=404`;
}

/** For example "3 accounts added, 1 was already there." */
export function describeImport({ added, duplicates, invalid }: ImportSummary): string {
  const parts = [added === 1 ? "1 account added" : `${added} accounts added`];
  if (duplicates > 0) parts.push(duplicates === 1 ? "1 was already there" : `${duplicates} were already there`);
  if (invalid > 0) parts.push(`${invalid} could not be used`);
  return `${parts.join(", ")}.`;
}
