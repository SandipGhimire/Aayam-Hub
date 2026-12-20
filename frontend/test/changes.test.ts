import { describe, expect, it } from "vitest";

import { applyChange } from "@/core/lib/vault";
import type { Change } from "@/core/types/authenticator/authenticator.type";
import { account, workspace } from "./helpers";

const data = {
  workspaces: [workspace("w1"), workspace("w2")],
  accounts: [account("a1"), account("a2", { workspaceId: "w2" })],
};

describe("applyChange", () => {
  it.each<Change>([
    { type: "workspace.add", workspace: workspace("w3") },
    { type: "workspace.update", workspaceId: "w1", changes: { name: "New" } },
    { type: "workspace.delete", workspaceId: "w2" },
    { type: "account.add", account: account("a3") },
    { type: "account.update", accountId: "a1", changes: { pinned: true, workspaceId: "w2" } },
    { type: "account.delete", accountId: "a1" },
  ])("$type changes the lists, and doing it twice is the same as once", (change) => {
    const once = applyChange(data, change);
    expect(once).not.toEqual(data);
    expect(applyChange(once, change)).toEqual(once);
  });

  it("deletes the accounts of a deleted workspace", () => {
    const { accounts } = applyChange(data, { type: "workspace.delete", workspaceId: "w2" });
    expect(accounts.map(({ id }) => id)).toEqual(["a1"]);
  });

  it("keeps the last workspace", () => {
    const one = { workspaces: [workspace("w1")], accounts: [account("a1")] };
    expect(applyChange(one, { type: "workspace.delete", workspaceId: "w1" })).toBe(one);
  });

  it("puts a new account of a deleted workspace into the first one", () => {
    const result = applyChange(data, { type: "account.add", account: account("a3", { workspaceId: "gone" }) });
    expect(result.accounts.at(-1)?.workspaceId).toBe("w1");
  });

  it("does not move an account to a deleted workspace", () => {
    const change: Change = { type: "account.update", accountId: "a1", changes: { workspaceId: "gone", name: "New" } };
    expect(applyChange(data, change).accounts[0]).toMatchObject({ workspaceId: "w1", name: "New" });
  });
});
