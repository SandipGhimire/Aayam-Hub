import { beforeEach, expect, it, vi } from "vitest";

import { deleteVault, loadVault, saveVault } from "@/core/lib/vault";
import type { Vault } from "@/core/types/authenticator/authenticator.type";
import { account, workspace } from "./helpers";

const storage = vi.hoisted(() => {
  const values = new Map<string, unknown>();
  const secrets = new Map<string, string>();
  const storeOf = (map: Map<string, unknown>) => ({
    get: async (key: string) => map.get(key) ?? null,
    set: async (key: string, value: unknown) => void map.set(key, value),
    remove: async (key: string) => void map.delete(key),
  });
  return { values, secrets, kvStore: storeOf(values), secureStore: storeOf(secrets) };
});
vi.mock("@/core/native/storage", () => ({ kvStore: storage.kvStore, secureStore: storage.secureStore }));

const vault: Vault = {
  version: 1,
  userId: "u1",
  workspaces: [workspace("w1")],
  accounts: [account("a1")],
  pending: [{ id: "p1", change: { type: "account.add", account: account("a1") } }],
};
const [VAULT, KEY] = ["authenticator.vault", "authenticator.vaultKey"];

beforeEach(() => {
  storage.values.clear();
  storage.secrets.clear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

it("saves and loads, without anything readable in the storage", async () => {
  await saveVault(vault);
  expect(await loadVault("u1")).toEqual(vault);
  expect(atob(storage.values.get(VAULT) as string)).not.toContain("JBSWY3DPEHPK3PXP");
});

it("keeps the last of several saves", async () => {
  await Promise.all([saveVault(vault), saveVault({ ...vault, accounts: [] }), saveVault({ ...vault, pending: [] })]);
  expect(await loadVault("u1")).toEqual({ ...vault, pending: [] });
});

it("gives nothing for another user, a wrong key or a damaged block", async () => {
  await saveVault(vault);
  expect(await loadVault("u2")).toBeNull();

  const key = storage.secrets.get(KEY)!;
  storage.secrets.set(KEY, btoa("x".repeat(32)));
  expect(await loadVault("u1")).toBeNull();

  storage.secrets.set(KEY, key);
  storage.values.set(VAULT, (storage.values.get(VAULT) as string).slice(0, -8));
  expect(await loadVault("u1")).toBeNull();
});

it("deletes the block and its key, also right after a save", async () => {
  await Promise.all([saveVault(vault), deleteVault()]);
  expect(storage.values.size + storage.secrets.size).toBe(0);
});
