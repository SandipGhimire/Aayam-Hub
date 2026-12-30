import type { RouteRecordRaw } from "vue-router";

export const serversRoutes: RouteRecordRaw[] = [
  {
    path: "servers",
    name: "servers",
    component: () => import("@/views/Servers/Index.vue"),
    meta: { title: "Servers" },
  },
  {
    path: "servers/:id",
    name: "servers.detail",
    component: () => import("@/views/Servers/Detail.vue"),
    meta: { title: "Server" },
  },
];
