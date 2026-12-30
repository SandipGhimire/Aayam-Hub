import type { RouteRecordRaw } from "vue-router";
import { authenticatorRoutes } from "./authenticator.router";
import { moneyRoutes } from "./money.router";
import { serversRoutes } from "./servers.router";

/** Pages to try new components on. The built app does not have them. */
const devRoutes: RouteRecordRaw[] = import.meta.env.DEV
  ? [
      {
        path: "dev/calendar",
        name: "dev.calendar",
        component: () => import("@/views/Dev/Calendar.vue"),
        meta: { title: "Calendar" },
      },
    ]
  : [];

/** Pages that need a sign-in, all inside `AuthLayout`. */
export const authRoutes: RouteRecordRaw = {
  path: "/",
  component: () => import("@/layouts/AuthLayout.vue"),
  meta: { requireAuth: true },
  children: [
    { path: "", name: "home", component: () => import("@/views/Home/Index.vue"), meta: { title: "Home" } },
    ...authenticatorRoutes,
    moneyRoutes,
    ...serversRoutes,
    {
      path: "settings",
      name: "settings",
      component: () => import("@/views/Settings/Index.vue"),
      meta: { title: "Settings" },
    },
    {
      path: "settings/notifications",
      name: "settings.notifications",
      component: () => import("@/views/Settings/Notifications.vue"),
      meta: { title: "Notifications" },
    },
    { path: "about", name: "about", component: () => import("@/views/About/Index.vue"), meta: { title: "About" } },
    ...devRoutes,
  ],
};
