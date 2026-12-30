import { Notifications, onNotificationTap } from "@wefterjs/notifications";
import { onPushMessage, onPushTarget, Push, type PushTarget } from "@wefterjs/push-notification";
import type { Router } from "vue-router";

import { api } from "@/core/app/api";
import { APP_CONFIG } from "@/core/app/config";
import { notifications as endpoints } from "@/core/app/endpoints";
import { useToastStore } from "@/stores/App/toast.store";
import { isNative } from "./platform";

let currentTarget: string | null = null;
let listenersBound = false;

async function saveTarget(target: PushTarget): Promise<void> {
  currentTarget = target.target;
  try {
    await api.post(endpoints.token, { provider: target.provider, target: target.target });
  } catch (error) {
    console.warn(`[${APP_CONFIG.name}] Could not save push token`, error);
  }
}

export async function initNotifications(router: Router): Promise<void> {
  if (!isNative) return;

  try {
    await Notifications.createChannel({
      id: "alerts",
      name: "Alerts",
      description: "Server and subscription alerts",
      importance: "high",
    });

    const permission = await Notifications.checkPermissions();
    if (permission === "prompt") {
      await Notifications.requestPermissions();
    }

    if (!listenersBound) {
      listenersBound = true;
      onPushTarget((target) => {
        void saveTarget(target);
      });
      onPushMessage((message) => {
        if (!message.silent && message.title) {
          useToastStore().show(`${message.title}: ${message.body}`);
        }
      });
      onNotificationTap((event) => {
        const route =
          typeof event.data?.route === "string"
            ? event.data.route
            : typeof event.link === "string"
              ? event.link
              : "";
        if (route) void router.push(route);
      });
    }

    const target = await Push.register({ foreground: "show" });
    await saveTarget(target);
  } catch (error) {
    console.warn(`[${APP_CONFIG.name}] Could not set up notifications`, error);
  }
}

export async function unregisterNotifications(): Promise<void> {
  if (!isNative) return;
  try {
    if (currentTarget) {
      await api.delete(endpoints.token, { data: { target: currentTarget } });
      currentTarget = null;
    }
    await Push.unregister();
  } catch (error) {
    console.warn(`[${APP_CONFIG.name}] Could not unregister push token`, error);
  }
}

export async function showLocalNotification(title: string, body: string, data?: Record<string, unknown>): Promise<void> {
  if (!isNative) return;
  try {
    await Notifications.show({
      title,
      body,
      channel: "alerts",
      data,
    });
  } catch (error) {
    console.warn(`[${APP_CONFIG.name}] Could not show notification`, error);
  }
}
