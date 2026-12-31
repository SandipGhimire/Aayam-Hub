import type { MoneyKind } from "@/core/types/money/money.type";

export const auth = {
  login: "/auth/login",
  refresh: "/auth/refresh",
  logout: "/auth/logout",
  me: "/auth/me",
};

export const authenticator = {
  all: "/authenticator",
  workspaces: "/authenticator/workspaces",
  workspace: (id: string) => `/authenticator/workspaces/${id}`,
  accounts: "/authenticator/accounts",
  account: (id: string) => `/authenticator/accounts/${id}`,
};

export const money = {
  all: "/money",
  list: (kind: MoneyKind) => `/money/${kind}`,
  item: (kind: MoneyKind, id: string) => `/money/${kind}/${id}`,
};

export const servers = {
  all: "/servers",
  discover: "/servers/discover",
  import: "/servers/import",
  reorder: "/servers/reorder",
  item: (id: string) => `/servers/${id}`,
  logs: (id: string) => `/servers/${id}/logs`,
  refresh: (id: string) => `/servers/${id}/refresh`,
  power: (id: string) => `/servers/${id}/power`,
  ackAlert: (alertId: string) => `/servers/alerts/${alertId}/ack`,
};

export const notifications = {
  status: "/notifications/status",
  token: "/notifications/token",
  test: "/notifications/test",
};

export const health = "/health";
