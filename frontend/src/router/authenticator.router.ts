import type { RouteRecordRaw } from "vue-router";

export const authenticatorRoutes: RouteRecordRaw[] = [
  {
    path: "authenticator",
    name: "authenticator",
    component: () => import("@/views/Authenticator/Accounts/Index.vue"),
    meta: { title: "Authenticator" },
  },
  {
    path: "authenticator/workspaces",
    name: "authenticator.workspaces",
    component: () => import("@/views/Authenticator/Workspaces/Index.vue"),
    meta: { title: "Workspaces" },
  },
  {
    path: "authenticator/transfer",
    name: "authenticator.transfer",
    component: () => import("@/views/Authenticator/Transfer/Index.vue"),
    meta: { title: "Import and export" },
  },
];
