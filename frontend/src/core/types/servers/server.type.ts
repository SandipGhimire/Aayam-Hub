export type ServerStatus = "online" | "offline" | "unknown";
export type PowerAction = "boot" | "shutdown" | "restart" | "poweroff";
export type LogRange = "24h" | "7d" | "30d";

export interface ServerDetails {
  uuid?: string;
  cpuCores?: number | null;
  memoryMb?: number | null;
  diskGb?: number | null;
  bandwidthGb?: number | null;
  osName?: string;
  nodeName?: string;
  location?: string;
  hypervisor?: string;
  planName?: string;
  mac?: string;
  gateway?: string;
  netmask?: string;
  uefi?: boolean;
  rescue?: boolean;
  vncEnabled?: boolean;
  isoMounted?: boolean;
  protected?: boolean;
  migrating?: boolean;
  deleting?: boolean;
  backupCreating?: boolean;
  bootOrder?: string[];
  monthlyPeriodStart?: string;
  monthlyPeriodEnd?: string;
  serverCreatedAt?: string;
  trafficRxBytes?: number | null;
  trafficTxBytes?: number | null;
  ipv4List?: string[];
  ipv6List?: string[];
}

export interface ServerMetrics {
  latencyMs: number | null;
  cpuPct: number | null;
  memoryUsedMb: number | null;
  diskUsedGb: number | null;
  bandwidthUsedGb: number | null;
}

export interface VpsServer {
  id: string;
  label: string;
  groupName: string;
  sortOrder: number;
  panelUrl: string;
  serverId: string;
  lastStatus: ServerStatus;
  powerState: string;
  hostname: string;
  primaryIp: string;
  suspended: boolean;
  details: ServerDetails;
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

export interface ServerMetricLog {
  id: string;
  serverId: string;
  status: ServerStatus;
  powerState: string;
  latencyMs: number | null;
  cpuPct: number | null;
  memoryUsedMb: number | null;
  diskUsedGb: number | null;
  bandwidthUsedGb: number | null;
  error: string;
  checkedAt: number;
}

export interface ServerLogSummary {
  range: LogRange;
  totalChecks: number;
  downChecks: number;
  uptimePct: number | null;
  avgLatencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  avgCpuPct: number | null;
  avgMemoryUsedMb: number | null;
}

export interface ServerDetailResponse {
  server: VpsServer;
  events: DowntimeEvent[];
  logs: ServerMetricLog[];
  recentLogs: ServerMetricLog[];
  summary: ServerLogSummary;
}

export interface DiscoveredServer {
  serverId: string;
  name: string;
  hostname: string;
  primaryIp: string;
  suspended: boolean;
  powerState: string;
  isOnline: boolean;
  details: ServerDetails;
  metrics: ServerMetrics;
  alreadyImported: boolean;
}

export interface DiscoverServersPayload {
  panelUrl: string;
  apiToken: string;
}

export interface ImportServersPayload {
  panelUrl: string;
  apiToken: string;
  groupName?: string;
  servers: Array<{ serverId: string; label?: string }>;
}

export interface CreateServerPayload {
  label?: string;
  groupName?: string;
  panelUrl: string;
  serverId: string;
  apiToken: string;
}

export interface UpdateServerPayload {
  label?: string;
  groupName?: string;
  panelUrl?: string;
  serverId?: string;
  apiToken?: string;
}

export interface ReorderServerItem {
  id: string;
  sortOrder: number;
  groupName?: string;
}
