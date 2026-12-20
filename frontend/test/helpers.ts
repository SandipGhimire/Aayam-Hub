import type { Account, Workspace } from "@/core/types/authenticator/authenticator.type";

export const workspace = (id: string, name = id): Workspace => ({ id, name, color: "#7ec1f0", createdAt: 1 });

export const account = (id: string, changes: Partial<Account> = {}): Account => ({
  id,
  workspaceId: "w1",
  name: id,
  username: "",
  secret: "JBSWY3DPEHPK3PXP",
  algorithm: "SHA1",
  digits: 6,
  period: 30,
  pinned: false,
  createdAt: 1,
  ...changes,
});
