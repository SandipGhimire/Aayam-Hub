import type { RouteRecordRaw } from "vue-router";

/** All inside `views/Money/Index.vue`, which has what every Money page needs. */
export const moneyRoutes: RouteRecordRaw = {
  path: "money",
  component: () => import("@/views/Money/Index.vue"),
  meta: { isWide: true },
  children: [
    {
      path: "",
      name: "money",
      component: () => import("@/views/Money/Overview/Index.vue"),
      meta: { title: "Money" },
    },
    {
      path: "people",
      name: "money.people",
      component: () => import("@/views/Money/People/Index.vue"),
      meta: { title: "People" },
    },
    {
      path: "people/:id",
      name: "money.person",
      component: () => import("@/views/Money/Statement/Index.vue"),
      meta: { title: "Statement" },
    },
    {
      path: "accounts/:id",
      name: "money.account",
      component: () => import("@/views/Money/Statement/Index.vue"),
      meta: { title: "Statement" },
    },
    {
      path: "subscriptions",
      name: "money.subscriptions",
      component: () => import("@/views/Money/Subscriptions/Index.vue"),
      meta: { title: "Subscriptions" },
    },
    {
      path: "subscriptions/:id",
      name: "money.subscription",
      component: () => import("@/views/Money/Subscription/Index.vue"),
      meta: { title: "Subscription" },
    },
    {
      path: "history",
      name: "money.history",
      component: () => import("@/views/Money/History/Index.vue"),
      meta: { title: "History" },
    },
    {
      path: "reports",
      name: "money.reports",
      component: () => import("@/views/Money/Reports/Index.vue"),
      meta: { title: "Reports" },
    },
    {
      path: "manage",
      name: "money.manage",
      component: () => import("@/views/Money/Manage/Index.vue"),
      meta: { title: "Accounts and categories" },
    },
  ],
};
