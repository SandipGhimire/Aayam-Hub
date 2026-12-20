import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthenticatorData } from "@/core/types/authenticator/authenticator.type";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useSyncStore } from "@/stores/Authenticator/sync.store";
import { account, workspace } from "./helpers";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/core/app/api", () => ({ api, publicApi: api, setSessionEndHandler: () => {} }));
vi.mock("@/core/native/platform", () => ({ isNative: false }));
vi.mock("@/core/native/storage", () => ({ kvStore: { get: async () => null, set: async () => {} } }));

let server: AuthenticatorData;
let store: ReturnType<typeof useAuthenticatorStore>;
let sync: ReturnType<typeof useSyncStore>;

function refuse(status: number, body: object = { message: "Refused." }): AxiosError {
  return new AxiosError("refused", undefined, undefined, undefined, { status, data: body } as AxiosResponse);
}
const offline = () => new AxiosError("Network Error");
const names = () => store.accounts.map(({ name }) => name);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  setActivePinia(createPinia());
  server = { workspaces: [workspace("w1")], accounts: [account("a1")] };
  api.get.mockImplementation(async () => ({ data: { data: structuredClone(server) } }));
  store = useAuthenticatorStore();
  sync = useSyncStore();
  await store.load("u1");
  await sync.sync();
  api.get.mockClear();
});

describe("sync", () => {
  it("sends changes in order, without the date, and takes over the server's lists", async () => {
    api.post.mockImplementation(async (_url, body) => server.accounts.push({ ...body, createdAt: 5 }));
    await store.addAccounts([{ name: "New", secret: "GEZDGNBV" }]);
    await store.updateAccount("a1", { pinned: true });
    expect(names()).toEqual(["a1", "New"]);
    expect(sync.status).toBe("waiting");

    await sync.sync();
    expect(api.post.mock.calls[0]![1]).not.toHaveProperty("createdAt");
    expect(api.post.mock.invocationCallOrder[0]).toBeLessThan(api.patch.mock.invocationCallOrder[0]!);
    expect(store.pending).toEqual([]);
    expect(sync.status).toBe("synced");
  });

  it("keeps a change while offline, and sends it again with the same id after a lost reply", async () => {
    api.post.mockRejectedValueOnce(offline()).mockResolvedValue({});
    await store.addAccounts([{ name: "New", secret: "GEZDGNBV" }]);
    await sync.sync();
    expect(sync.status).toBe("offline");
    expect(names()).toContain("New");

    await vi.advanceTimersByTimeAsync(5_000);
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(api.post.mock.calls[1]![1].id).toBe(api.post.mock.calls[0]![1].id);
    expect(store.pending).toEqual([]);
  });

  it("drops a change to something deleted elsewhere", async () => {
    api.patch.mockRejectedValue(refuse(404));
    server.accounts = [];
    await store.updateAccount("a1", { name: "Renamed" });
    await sync.sync();
    expect(sync.status).toBe("synced");
    expect(names()).toEqual([]);
  });

  it("gets a workspace back that the server would not delete", async () => {
    server.workspaces.push(workspace("w2"));
    await sync.sync();
    server.workspaces.pop();
    api.delete.mockRejectedValue(refuse(409));
    await store.deleteWorkspace("w1");
    expect(store.workspaces.map(({ id }) => id)).toEqual(["w2"]);
    await sync.sync();
    expect(store.workspaces.map(({ id }) => id)).toEqual(["w1"]);
    expect(store.pending).toEqual([]);
  });

  it("puts a new account into the first workspace when its own is gone", async () => {
    server.workspaces.push(workspace("w2"));
    await sync.sync();
    await store.addAccounts([{ name: "New", secret: "GEZDGNBV" }], "w2");
    server.workspaces.pop();
    api.post.mockRejectedValueOnce(refuse(422, { errors: { workspaceId: ["Unknown."] } })).mockResolvedValue({});
    await sync.sync();
    expect(api.post.mock.calls[1]![1]).toMatchObject({ name: "New", workspaceId: "w1" });
    expect(store.pending).toEqual([]);
  });

  it("sets a refused change aside, goes on with the others, and can retry or discard it", async () => {
    server.accounts.push(account("a2"));
    await sync.sync();
    api.patch.mockImplementation(async (url: string) => {
      if (url.includes("a1")) throw refuse(422, { message: "Too long." });
    });
    await store.updateAccount("a1", { name: "Bad" });
    await store.updateAccount("a2", { name: "Good" });
    await sync.sync();
    expect(sync.status).toBe("problem");
    expect(store.problems).toMatchObject([{ error: "Too long.", change: { accountId: "a1" } }]);
    expect(store.pending).toHaveLength(1);

    await sync.retry(store.problems[0]!);
    expect(store.problems).toHaveLength(1);
    await sync.discard(store.problems[0]!);
    expect(sync.status).toBe("synced");
    expect(names()).toContain("a1");
  });

  it("keeps a change made during a sync", async () => {
    let finish = () => {};
    api.get.mockImplementationOnce(async () => {
      const lists = structuredClone(server);
      await new Promise<void>((resolve) => (finish = resolve));
      return { data: { data: lists } };
    });
    const running = sync.sync();
    await vi.advanceTimersByTimeAsync(0);
    await store.updateAccount("a1", { name: "Renamed" });
    finish();
    await running;
    expect(names()).toEqual(["Renamed"]);
    expect(store.pending).toHaveLength(1);
  });

  it("does not bring accounts back after the app was locked", async () => {
    let finish = () => {};
    api.get.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      return { data: { data: server } };
    });
    const running = sync.sync();
    await vi.advanceTimersByTimeAsync(0);
    sync.stop();
    store.clear();
    finish();
    await running;
    expect(store.isReady).toBe(false);
    expect(store.accounts).toEqual([]);
    expect(sync.status).toBe("synced");
  });

  it("does not add the same account twice", async () => {
    expect(
      await store.addAccounts([
        { name: "Copy", secret: "jbsw y3dp ehpk 3pxp" },
        { name: "New", secret: "GEZDGNBV" },
        { name: "New again", secret: "GEZDGNBV" },
        { name: "Broken", secret: "1" },
      ]),
    ).toEqual({ added: 1, duplicates: 2, invalid: 1 });
  });
});
