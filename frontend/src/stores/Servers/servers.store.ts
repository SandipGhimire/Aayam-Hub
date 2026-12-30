import { defineStore } from "pinia";
import { ref } from "vue";

import { api } from "@/core/app/api";
import { servers as endpoints } from "@/core/app/endpoints";
import type { ApiResponse } from "@/core/types/app/api.type";
import type {
  CreateServerPayload,
  DowntimeAlert,
  DowntimeEvent,
  PowerAction,
  UpdateServerPayload,
  VpsServer,
} from "@/core/types/servers/server.type";
import { errorMessage } from "@/core/utils/error.util";

export const useServersStore = defineStore("servers", () => {
  const servers = ref<VpsServer[]>([]);
  const alerts = ref<DowntimeAlert[]>([]);
  const isLoading = ref(false);
  const loadError = ref("");

  function upsert(server: VpsServer): void {
    const index = servers.value.findIndex((item) => item.id === server.id);
    if (index === -1) servers.value.unshift(server);
    else servers.value[index] = server;
  }

  async function load(): Promise<void> {
    isLoading.value = true;
    loadError.value = "";
    try {
      const { data } = await api.get<ApiResponse<{ servers: VpsServer[]; alerts: DowntimeAlert[] }>>(endpoints.all);
      servers.value = data.data.servers;
      alerts.value = data.data.alerts;
    } catch (error) {
      loadError.value = errorMessage(error);
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchDetail(id: string): Promise<{ server: VpsServer; events: DowntimeEvent[] }> {
    const { data } = await api.get<ApiResponse<{ server: VpsServer; events: DowntimeEvent[] }>>(endpoints.item(id));
    upsert(data.data.server);
    return data.data;
  }

  async function addServer(payload: CreateServerPayload): Promise<VpsServer> {
    const { data } = await api.post<ApiResponse<VpsServer>>(endpoints.all, payload);
    upsert(data.data);
    await load();
    return data.data;
  }

  async function updateServer(id: string, payload: UpdateServerPayload): Promise<VpsServer> {
    const { data } = await api.patch<ApiResponse<VpsServer>>(endpoints.item(id), payload);
    upsert(data.data);
    return data.data;
  }

  async function removeServer(id: string): Promise<void> {
    await api.delete(endpoints.item(id));
    servers.value = servers.value.filter((item) => item.id !== id);
    alerts.value = alerts.value.filter((item) => item.serverId !== id);
  }

  async function refreshServer(id: string): Promise<VpsServer> {
    const { data } = await api.post<ApiResponse<VpsServer>>(endpoints.refresh(id));
    upsert(data.data);
    return data.data;
  }

  async function sendPower(id: string, action: PowerAction): Promise<VpsServer> {
    const { data } = await api.post<ApiResponse<VpsServer>>(endpoints.power(id), { action });
    upsert(data.data);
    return data.data;
  }

  async function dismissAlert(alertId: string): Promise<void> {
    await api.post(endpoints.ackAlert(alertId));
    alerts.value = alerts.value.filter((item) => item.id !== alertId);
  }

  return {
    servers,
    alerts,
    isLoading,
    loadError,
    load,
    fetchDetail,
    addServer,
    updateServer,
    removeServer,
    refreshServer,
    sendPower,
    dismissAlert,
  };
});
