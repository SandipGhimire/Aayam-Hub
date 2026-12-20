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

export const health = "/health";
