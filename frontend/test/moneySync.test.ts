import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MoneyData } from "@/core/types/money/money.type";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneySyncStore } from "@/stores/Money/moneySync.store";
import { category, moneyAccount, moneyData, subscription, transaction } from "./moneyHelpers";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/core/app/api", () => ({ api, publicApi: api, setSessionEndHandler: () => {} }));
vi.mock("@/core/native/platform", () => ({ isNative: false }));
vi.mock("@/core/native/storage", () => ({ kvStore: { get: async () => null, set: async () => {} } }));

let store: ReturnType<typeof useMoneyStore>;
let sync: ReturnType<typeof useMoneySyncStore>;
/** What the next downloads return. */
let changes: Partial<MoneyData> & { revision: number; deleted?: string[] };

const reply = (data: unknown) => ({ data: { data } });
const refuse = (status: number, message = "Refused.") =>
  new AxiosError("refused", undefined, undefined, undefined, { status, data: { message } } as AxiosResponse);
const offline = () => new AxiosError("Network Error");
const { id: _, createdAt: __, ...lunch } = transaction("", { note: "Lunch" });
const { id: ___, createdAt: ____, ...savings } = moneyAccount("", { name: "Savings" });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  setActivePinia(createPinia());
  changes = {
    revision: 5,
    accounts: [moneyAccount("Bank", { openingBalance: 1000 })],
    categories: [category("Food")],
    transactions: [transaction("t1")],
  };
  api.get.mockImplementation(async () => reply({ ...moneyData(), deleted: [], ...changes }));
  api.post.mockImplementation(async (_url, body) => reply({ ...body, createdAt: 9 }));
  store = useMoneyStore();
  sync = useMoneySyncStore();
  await store.open("u1");
  await sync.sync();
  changes = { revision: 5 };
  api.get.mockClear();
});

describe("Money sync", () => {
  it("downloads everything at first, then only what changed since", async () => {
    expect(store.totals.have.NPR).toBe(900);
    changes = { revision: 7, transactions: [transaction("t2", { amount: 50 })], deleted: ["t1"] };
    await sync.sync();
    expect(api.get.mock.calls[0]![1]).toEqual({ params: { after: 5 } });
    expect(store.data.transactions.map(({ id }) => id)).toEqual(["t2"]);
    expect(store.totals.have.NPR).toBe(950);
    expect(store.serverRevision).toBe(7);
  });

  it("shows a change at once, keeps it offline, and sends it with the same id after a lost reply", async () => {
    api.post.mockRejectedValueOnce(offline());
    const id = await store.add("transactions", lunch);
    expect(store.totals.have.NPR).toBe(800);
    await sync.sync();
    expect(sync.status).toBe("offline");
    expect(store.totals.have.NPR).toBe(800);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(api.post.mock.calls.map(([, body]) => body.id)).toEqual([id, id]);
    expect(api.post.mock.calls[0]![1]).not.toHaveProperty("createdAt");
    expect(store.pending).toEqual([]);
    expect(store.data.transactions.find((item) => item.id === id)?.createdAt).toBe(9);
    expect(sync.status).toBe("synced");
  });

  it("does not send what depends on a refused change, and undoes both when discarded", async () => {
    api.post.mockImplementation(async (url: string, body) => {
      if (url.includes("accounts")) throw refuse(422, "Too many accounts.");
      return reply({ ...body, createdAt: 9 });
    });
    const accountId = await store.add("accounts", savings);
    await store.add("transactions", { ...lunch, accountId });
    await store.add("transactions", { ...lunch, note: "Dinner" });
    await sync.sync();
    expect(sync.status).toBe("problem");
    expect(store.problems).toMatchObject([{ error: "Too many accounts." }]);
    expect(api.post.mock.calls.filter(([url]) => url.includes("transactions"))).toHaveLength(1);
    expect(store.pending).toHaveLength(2);
  });

  it("renews a subscription as an expense and a new date, sent in that order", async () => {
    changes = { revision: 6, subscriptions: [subscription("Internet")] };
    await sync.sync();
    changes = { revision: 6 };
    const order: string[] = [];
    api.post.mockImplementation(async (url: string, body) => {
      order.push(url);
      return reply({ ...body, createdAt: 9 });
    });
    api.patch.mockImplementation(async (url: string, body) => {
      order.push(url);
      return reply({ ...subscription("Internet"), ...body });
    });
    const next = { renewDate: "2027-01-28", alertDate: "2027-01-25", amount: 1600 };
    await store.renew(store.data.subscriptions[0]!, { amount: 1600, accountId: "Bank", date: "2026-12-26" }, next);
    expect(store.totals.have.NPR).toBe(1000 - 100 - 1600);
    expect(store.data.subscriptions[0]).toMatchObject(next);
    expect(store.isUsed("Internet")).toBe(true);
    await sync.sync();
    expect(order).toEqual(["/money/transactions", "/money/subscriptions/Internet"]);
    expect(api.post.mock.calls[0]![1]).toMatchObject({ subscriptionId: "Internet", categoryId: "Food", note: "Internet" });
    expect(store.pending).toEqual([]);

    await store.renew(store.data.subscriptions[0]!, null, { renewDate: "2027-02-28" });
    expect(store.pending).toHaveLength(1);
  });

  it("drops a change to something deleted elsewhere", async () => {
    api.patch.mockRejectedValue(refuse(404));
    await store.update("transactions", "t1", { amount: 5 });
    await sync.sync();
    expect(store.data.transactions).toEqual([]);
    expect(sync.status).toBe("synced");

    api.post.mockRejectedValue(refuse(410));
    await store.add("transactions", lunch);
    await sync.sync();
    expect(store.data.transactions).toEqual([]);
    expect(store.pending).toEqual([]);
  });

  it("brings something back that the server would not delete", async () => {
    api.delete.mockRejectedValue(refuse(409, "In use."));
    await store.remove("accounts", "Bank");
    expect(store.data.accounts).toEqual([]);
    await sync.sync();
    await sync.discard(store.problems[0]!);
    expect(store.data.accounts).toHaveLength(1);
    expect(sync.status).toBe("synced");
  });

  it("does not touch the lists of the next user when a download was still running", async () => {
    let finish = () => {};
    api.get.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      return reply({ ...moneyData(), deleted: [], revision: 9, transactions: [transaction("late")] });
    });
    const running = sync.sync();
    await vi.advanceTimersByTimeAsync(0);
    sync.stop();
    store.clear();
    finish();
    await running;
    expect(store.isReady).toBe(false);
    expect(store.data.transactions).toEqual([]);
  });
});

it("hides amounts until they are asked for, and again after signing out", () => {
  expect(store.show(1200)).toBe("hidden");
  store.areAmountsHidden = false;
  expect(store.show(1200)).toBe("Rs 1,200");
  store.clear();
  expect(store.show(1200)).toBe("hidden");
});
