import { createRouter, createWebHashHistory } from "vue-router";
import { authRoutes } from "./auth.router";

/** Uses hash history because the built app opens at `/index.html`, which has no route of its own. */
export default createRouter({
  history: createWebHashHistory(),
  scrollBehavior: (_to, _from, savedPosition) => savedPosition ?? { top: 0 },
  routes: [
    authRoutes,
    {
      path: "/login",
      component: () => import("@/layouts/GuestLayout.vue"),
      meta: { onlyGuest: true },
      children: [
        { path: "", name: "login", component: () => import("@/views/Auth/Login.vue"), meta: { title: "Sign in" } },
      ],
    },
    { path: "/:path(.*)*", name: "404", component: () => import("@/views/404.vue"), meta: { title: "Not found" } },
  ],
});
