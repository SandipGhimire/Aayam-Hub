import { defineStore } from "pinia";
import { ref } from "vue";

import { isNetworkError } from "@/composables/useOnlineStatus";
import { api } from "@/core/app/api";
import { servers as endpoints } from "@/core/app/endpoints";
import type { ApiResponse } from "@/core/types/app/api.type";
import type {
  CreateServerPayload,
  DiscoveredServer,
  DiscoverServersPayload,
  DowntimeAlert,
  ImportServersPayload,
  LogRange,
  PowerAction,
  ReorderServerItem,
  ServerDetailResponse,
  ServerLogSummary,
  ServerMetricLog,
  UpdateServerPayload,
  VpsServer,
} from "@/core/types/servers/server.type";
import { errorMessage } from "@/core/utils/error.util";

export const useServersStore = defineStore("servers", () => {
  const servers = ref<VpsServer[]>([]);
  const alerts = ref<DowntimeAlert[]>([]);
  const isLoading = ref(false);
  const loadError = ref("");
  const isOfflineError = ref(false);

  function upsert(server: VpsServer): void {
    const index = servers.value.findIndex((item) => item.id === server.id);
    if (index === -1) servers.value.unshift(server);
    else servers.value[index] = server;
  }

  async function load(): Promise<void> {
    isLoading.value = true;
    loadError.value = "";
    isOfflineError.value = false;
    try {
      const { data } = await api.get<ApiResponse<{ servers: VpsServer[]; alerts: DowntimeAlert[] }>>(endpoints.all);
      servers.value = data.data.servers;
      alerts.value = data.data.alerts;
    } catch (error) {
      isOfflineError.value = isNetworkError(error);
      loadError.value = errorMessage(error);
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchDetail(id: string, range: LogRange = "7d"): Promise<ServerDetailResponse> {
    const { data } = await api.get<ApiResponse<ServerDetailResponse>>(endpoints.item(id), {
      params: { range },
    });
    upsert(data.data.server);
    return data.data;
  }

  async function fetchLogs(
    id: string,
    range: LogRange = "7d",
  ): Promise<{ logs: ServerMetricLog[]; recentLogs: ServerMetricLog[]; summary: ServerLogSummary }> {
    const { data } = await api.get<
      ApiResponse<{ logs: ServerMetricLog[]; recentLogs: ServerMetricLog[]; summary: ServerLogSummary }>
    >(endpoints.logs(id), { params: { range } });
    return data.data;
  }

  async function discoverServers(payload: DiscoverServersPayload): Promise<DiscoveredServer[]> {
    const { data } = await api.post<ApiResponse<{ servers: DiscoveredServer[] }>>(endpoints.discover, payload);
    return data.data.servers;
  }

  async function importServers(payload: ImportServersPayload): Promise<{ imported: VpsServer[]; skipped: number }> {
    const { data } = await api.post<ApiResponse<{ imported: VpsServer[]; skipped: number }>>(endpoints.import, payload);
    for (const item of data.data.imported) upsert(item);
    await load();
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

  async function reorderServers(items: ReorderServerItem[]): Promise<void> {
    const orderMap = new Map(items.map((item) => [item.id, item]));
    servers.value = servers.value
      .map((server) => {
        const update = orderMap.get(server.id);
        if (!update) return server;
        return {
          ...server,
          sortOrder: update.sortOrder,
          ...(update.groupName !== undefined ? { groupName: update.groupName } : {}),
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const { data } = await api.post<ApiResponse<{ servers: VpsServer[] }>>(endpoints.reorder, { items });
    servers.value = data.data.servers;
  }

  return {
    servers,
    alerts,
    isLoading,
    loadError,
    isOfflineError,
    load,
    fetchDetail,
    fetchLogs,
    discoverServers,
    importServers,
    addServer,
    updateServer,
    removeServer,
    refreshServer,
    sendPower,
    dismissAlert,
    reorderServers,
  };
});
