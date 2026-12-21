import type { RouteRecordRaw } from "vue-router";
import { authenticatorRoutes } from "./authenticator.router";

/** Pages that need a sign-in, all inside `AuthLayout`. */
export const authRoutes: RouteRecordRaw = {
  path: "/",
  component: () => import("@/layouts/AuthLayout.vue"),
  meta: { requireAuth: true },
  children: [
    { path: "", name: "home", component: () => import("@/views/Home/Index.vue"), meta: { title: "Home" } },
    ...authenticatorRoutes,
    {
      path: "settings",
      name: "settings",
      component: () => import("@/views/Settings/Index.vue"),
      meta: { title: "Settings" },
    },
    { path: "about", name: "about", component: () => import("@/views/About/Index.vue"), meta: { title: "About" } },
  ],
};
