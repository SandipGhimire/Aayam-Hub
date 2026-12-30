<script setup lang="ts">
import { Notifications, type NotificationPermission } from "@wefterjs/notifications";
import { ArrowLeft, Bell, RefreshCw, Send } from "@lucide/vue";
import { computed, onMounted, reactive, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";

import { api } from "@/core/app/api";
import { notifications as endpoints } from "@/core/app/endpoints";
import { initNotifications, showLocalNotification } from "@/core/native/notifications";
import { isNative } from "@/core/native/platform";
import type { ApiResponse } from "@/core/types/app/api.type";
import { errorMessage } from "@/core/utils/error.util";
import { useToastStore } from "@/stores/App/toast.store";
import { useMoneyStore } from "@/stores/Money/money.store";

interface PushStatus {
  firebaseConfigured: boolean;
  tokenCount: number;
  tokens: { id: string; provider: "fcm" | "apns"; hint: string; updatedAt: number }[];
}

const router = useRouter();
const toast = useToastStore();
const money = useMoneyStore();

const permission = ref<NotificationPermission | "web">("web");
const status = ref<PushStatus | null>(null);
const isLoading = ref(false);
const isSending = ref(false);

const form = reactive({
  title: "Subscription Reminder",
  body: "Tap to open the subscription page.",
  route: "/money/subscriptions",
});

const firstSubRoute = computed(() => {
  const first = money.data.subscriptions[0];
  return first ? `/money/subscriptions/${first.id}` : "/money/subscriptions";
});

async function refreshStatus(): Promise<void> {
  isLoading.value = true;
  try {
    if (isNative) {
      permission.value = await Notifications.checkPermissions();
    }
    const { data } = await api.get<ApiResponse<PushStatus>>(endpoints.status);
    status.value = data.data;
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void refreshStatus();
});

async function requestPermission(): Promise<void> {
  if (!isNative) return toast.show("Native permissions only apply on mobile.");
  permission.value = await Notifications.requestPermissions();
  await initNotifications(router);
  await refreshStatus();
}

async function reregister(): Promise<void> {
  await initNotifications(router);
  await refreshStatus();
  toast.show("Device push token refreshed.");
}

async function sendLocal(delaySeconds = 0): Promise<void> {
  if (!isNative) return toast.show("Local notifications only run on mobile.");
  try {
    if (delaySeconds > 0) {
      await Notifications.schedule({
        title: form.title,
        body: form.body,
        channel: "alerts",
        data: { route: form.route },
        at: Date.now() + delaySeconds * 1000,
      });
      toast.show(`Scheduled in ${delaySeconds}s.`);
    } else {
      await showLocalNotification(form.title, form.body, { route: form.route });
      toast.show("Local notification shown.");
    }
  } catch (error) {
    toast.show(errorMessage(error));
  }
}

async function sendPush(): Promise<void> {
  isSending.value = true;
  try {
    const { data } = await api.post<ApiResponse<{ sent: number }>>(endpoints.test, {
      title: form.title,
      body: form.body,
      route: form.route,
    });
    toast.show(`Sent to ${data.data.sent} device(s).`);
  } catch (error) {
    toast.show(errorMessage(error));
  } finally {
    isSending.value = false;
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between gap-3">
      <RouterLink :to="{ name: 'settings' }" class="inline-flex items-center gap-2 text-sm text-ash hover:text-paper">
        <ArrowLeft :size="16" />
        Settings
      </RouterLink>
      <AppButton variant="secondary" :disabled="isLoading" @click="refreshStatus">
        <RefreshCw :size="16" :class="{ 'animate-spin': isLoading }" />
        Refresh
      </AppButton>
    </div>

    <Panel title="Device & Backend Status">
      <div class="space-y-3 p-4 text-sm">
        <div class="flex items-center justify-between">
          <span class="text-ash">Platform</span>
          <span class="font-medium">{{ isNative ? "Native Mobile" : "Web Browser" }}</span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-ash">Notification permission</span>
          <span class="font-medium capitalize">{{ permission }}</span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-ash">Server Firebase configured</span>
          <span class="font-medium">{{ status ? (status.firebaseConfigured ? "Yes" : "No") : "—" }}</span>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-ash">Registered devices</span>
          <span class="font-medium">{{ status?.tokenCount ?? "—" }}</span>
        </div>
        <div v-if="status && status.tokens.length > 0" class="space-y-1 border-t border-line pt-2 text-xs text-ash">
          <p v-for="t in status.tokens" :key="t.id" class="font-mono">
            {{ t.provider.toUpperCase() }} ••••{{ t.hint }}
          </p>
        </div>
        <div class="flex flex-wrap gap-2 pt-2">
          <AppButton v-if="isNative" variant="secondary" @click="requestPermission">
            Request Permission
          </AppButton>
          <AppButton v-if="isNative" variant="secondary" @click="reregister">
            Re-register Push Token
          </AppButton>
        </div>
      </div>
    </Panel>

    <Panel title="Send Test Notification">
      <form class="space-y-4 p-4" @submit.prevent="sendPush">
        <FormField v-model="form.title" label="Title" required />
        <FormField v-model="form.body" label="Body" required />
        <FormField v-model="form.route" label="Target route on tap" placeholder="/money/subscriptions" />

        <div class="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            class="rounded-lg border border-line bg-surface px-2.5 py-1 text-ash hover:text-paper"
            @click="form.route = '/money/subscriptions'"
          >
            Subscriptions List
          </button>
          <button
            type="button"
            class="rounded-lg border border-line bg-surface px-2.5 py-1 text-ash hover:text-paper"
            @click="form.route = firstSubRoute"
          >
            First Subscription Item
          </button>
          <button
            type="button"
            class="rounded-lg border border-line bg-surface px-2.5 py-1 text-ash hover:text-paper"
            @click="form.route = '/settings'"
          >
            Settings
          </button>
        </div>

        <div class="flex flex-wrap gap-2 pt-2">
          <AppButton type="submit" :disabled="isSending">
            <Send :size="16" />
            {{ isSending ? "Sending..." : "Send Server Push" }}
          </AppButton>
          <AppButton type="button" variant="secondary" @click="sendLocal(0)">
            <Bell :size="16" />
            Local Now
          </AppButton>
          <AppButton type="button" variant="secondary" @click="sendLocal(5)">
            Local in 5s
          </AppButton>
        </div>
      </form>
    </Panel>
  </div>
</template>
