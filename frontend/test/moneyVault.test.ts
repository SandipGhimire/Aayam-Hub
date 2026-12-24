import { beforeEach, expect, it, vi } from "vitest";

import { deleteMoneyVault, loadMoneyVault, saveMoneyVault, type MoneyVault } from "@/core/lib/moneyVault";
import { moneyAccount, moneyData, transaction } from "./moneyHelpers";

const storage = vi.hoisted(() => {
  const values = new Map<string, unknown>();
  const secrets = new Map<string, unknown>();
  const writes: string[] = [];
  const storeOf = (map: Map<string, unknown>) => ({
    get: async (key: string) => map.get(key) ?? null,
    set: async (key: string, value: unknown) => {
      writes.push(key);
      map.set(key, value);
    },
    remove: async (key: string) => void map.delete(key),
  });
  return { values, secrets, writes, kvStore: storeOf(values), secureStore: storeOf(secrets) };
});
vi.mock("@/core/native/storage", () => ({ kvStore: storage.kvStore, secureStore: storage.secureStore }));

const vault: MoneyVault = {
  userId: "u1",
  revision: 7,
  data: moneyData({
    accounts: [moneyAccount("Bank")],
    transactions: [transaction("old", { date: "2025-03-01" }), transaction("new", { note: "Secret dinner" })],
  }),
  pending: [{ id: "p1", change: { type: "remove", kind: "transactions", id: "old" } }],
};

beforeEach(async () => {
  await deleteMoneyVault();
  storage.writes.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

it("saves and loads, without anything readable in the storage", async () => {
  await saveMoneyVault(vault);
  expect(await loadMoneyVault("u1")).toEqual(vault);
  expect(await loadMoneyVault("u2")).toBeNull();
  const text = [...storage.values.values()].map((value) => (typeof value === "string" ? atob(value) : "")).join();
  expect(text).not.toContain("Secret dinner");
});

it("only writes the years that changed", async () => {
  await saveMoneyVault(vault);
  storage.writes.length = 0;
  const [old, recent] = vault.data.transactions;
  await saveMoneyVault({ ...vault, data: { ...vault.data, transactions: [old!, { ...recent!, amount: 5 }] } });
  expect(storage.writes).toContain("money.year.2026");
  expect(storage.writes).not.toContain("money.year.2025");
});

it("asks for everything again when a year is lost, and keeps the waiting changes", async () => {
  await saveMoneyVault(vault);
  storage.values.delete("money.year.2025");
  expect(await loadMoneyVault("u1")).toMatchObject({ revision: 0, pending: vault.pending });
});

it("asks for everything again after an update of the app that added a list", async () => {
  const { subscriptions: _, ...older } = vault.data;
  await saveMoneyVault({ ...vault, data: older as typeof vault.data });
  const loaded = await loadMoneyVault("u1");
  expect(loaded).toMatchObject({ revision: 0, pending: vault.pending });
  expect(loaded?.data.subscriptions).toEqual([]);
});

it("deletes every block and the key", async () => {
  await saveMoneyVault(vault);
  await deleteMoneyVault();
  expect(storage.values.size + storage.secrets.size).toBe(0);
});
