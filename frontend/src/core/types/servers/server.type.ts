export type ServerStatus = "online" | "offline" | "unknown";
export type PowerAction = "boot" | "shutdown" | "restart" | "poweroff";

export interface VpsServer {
  id: string;
  label: string;
  panelUrl: string;
  serverId: string;
  tokenHint: string;
  lastStatus: ServerStatus;
  powerState: string;
  hostname: string;
  primaryIp: string;
  suspended: boolean;
  lastError: string;
  lastCheckedAt: number | null;
  lastDownAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface DowntimeEvent {
  id: string;
  serverId: string;
  status: "down" | "recovered";
  reason: string;
  startedAt: number;
  endedAt: number | null;
  acknowledged: boolean;
  createdAt: number;
}

export interface DowntimeAlert extends DowntimeEvent {
  serverLabel: string;
  panelUrl: string;
}

export interface CreateServerPayload {
  label?: string;
  panelUrl: string;
  serverId: string;
  apiToken: string;
}

export interface UpdateServerPayload {
  label?: string;
  panelUrl?: string;
  serverId?: string;
  apiToken?: string;
}
