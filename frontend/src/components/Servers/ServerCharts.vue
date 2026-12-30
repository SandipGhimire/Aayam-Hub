<script setup lang="ts">
import { computed, ref } from "vue";

import type { LogRange, ServerLogSummary, ServerMetricLog } from "@/core/types/servers/server.type";

const props = defineProps<{
  logs: ServerMetricLog[];
  recentLogs: ServerMetricLog[];
  summary: ServerLogSummary | null;
  range: LogRange;
  memoryTotalMb?: number | null;
  isLoading?: boolean;
}>();

const emit = defineEmits<{ "update:range": [range: LogRange] }>();

const ranges: Array<{ id: LogRange; label: string }> = [
  { id: "24h", label: "24h" },
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
];

const hoveredIndex = ref<number | null>(null);

const latencyPoints = computed(() => props.logs.filter((item) => item.latencyMs !== null));

const maxLatency = computed(() => {
  const vals = latencyPoints.value.map((item) => item.latencyMs ?? 0);
  return Math.max(100, ...vals);
});

const latencyChart = computed(() => {
  const items = props.logs;
  if (items.length < 2) return { line: "", area: "", dots: [] as Array<{ x: number; y: number; log: ServerMetricLog }> };
  const w = 600;
  const h = 140;
  const padY = 12;
  const max = maxLatency.value;
  const dots = items.map((log, i) => {
    const x = (i / (items.length - 1)) * w;
    const val = log.latencyMs ?? max;
    const y = h - padY - (Math.min(val, max) / max) * (h - padY * 2);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, log };
  });
  const line = dots.map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  return { line, area, dots };
});

const hasCpuMetrics = computed(() => props.logs.some((item) => item.cpuPct !== null));
const hasMemoryMetrics = computed(() => props.logs.some((item) => item.memoryUsedMb !== null) && (props.memoryTotalMb ?? 0) > 0);
const hasResourceMetrics = computed(() => hasCpuMetrics.value || hasMemoryMetrics.value);

function buildPercentLine(getter: (log: ServerMetricLog) => number | null): string {
  const items = props.logs;
  if (items.length < 2) return "";
  const w = 600;
  const h = 120;
  const padY = 10;
  const segments: string[] = [];
  items.forEach((log, i) => {
    const pct = getter(log);
    if (pct === null) return;
    const x = Math.round(((i / (items.length - 1)) * w) * 10) / 10;
    const clamped = Math.max(0, Math.min(100, pct));
    const y = Math.round((h - padY - (clamped / 100) * (h - padY * 2)) * 10) / 10;
    segments.push(`${segments.length === 0 ? "M" : "L"}${x},${y}`);
  });
  return segments.join(" ");
}

const cpuLine = computed(() => (hasCpuMetrics.value ? buildPercentLine((log) => log.cpuPct) : ""));
const memoryLine = computed(() => {
  const total = props.memoryTotalMb ?? 0;
  if (!hasMemoryMetrics.value || total <= 0) return "";
  return buildPercentLine((log) => (log.memoryUsedMb !== null ? (log.memoryUsedMb / total) * 100 : null));
});

const hoveredLog = computed(() => (hoveredIndex.value !== null ? props.logs[hoveredIndex.value] ?? null : null));

function formatShortTime(ms: number): string {
  return new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
</script>

<template>
  <div class="space-y-4">
    <!-- Range Header & Summary KPIs -->
    <Panel title="30-Day Monitoring & Logs">
      <template #actions>
        <div class="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs">
          <button
            v-for="item in ranges"
            :key="item.id"
            type="button"
            class="rounded-md px-2.5 py-1 font-medium transition-colors"
            :class="range === item.id ? 'bg-signal text-paper' : 'text-ash hover:text-paper'"
            @click="emit('update:range', item.id)"
          >
            {{ item.label }}
          </button>
        </div>
      </template>

      <div class="space-y-5 p-4">
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="rounded-xl border border-line bg-surface/50 p-3">
            <p class="text-xs text-ash">Uptime ({{ range }})</p>
            <p class="mt-1 text-lg font-semibold text-paper">
              {{ summary?.uptimePct !== null && summary?.uptimePct !== undefined ? `${summary.uptimePct}%` : "—" }}
            </p>
          </div>
          <div class="rounded-xl border border-line bg-surface/50 p-3">
            <p class="text-xs text-ash">Avg Latency</p>
            <p class="mt-1 text-lg font-semibold text-paper">
              {{ summary?.avgLatencyMs !== null && summary?.avgLatencyMs !== undefined ? `${summary.avgLatencyMs} ms` : "—" }}
            </p>
          </div>
          <div class="rounded-xl border border-line bg-surface/50 p-3">
            <p class="text-xs text-ash">Checks / Down</p>
            <p class="mt-1 text-lg font-semibold text-paper">
              {{ summary?.totalChecks ?? 0 }}
              <span class="text-sm font-normal" :class="(summary?.downChecks ?? 0) > 0 ? 'text-danger' : 'text-ash'">
                / {{ summary?.downChecks ?? 0 }}
              </span>
            </p>
          </div>
          <div class="rounded-xl border border-line bg-surface/50 p-3">
            <p class="text-xs text-ash">Avg CPU</p>
            <p class="mt-1 text-lg font-semibold text-paper">
              {{ summary?.avgCpuPct !== null && summary?.avgCpuPct !== undefined ? `${summary.avgCpuPct}%` : "N/A" }}
            </p>
          </div>
        </div>

        <!-- Status Timeline -->
        <div>
          <div class="mb-1.5 flex items-center justify-between text-xs text-ash">
            <span>Status Timeline (5-min intervals)</span>
            <span v-if="hoveredLog">
              {{ formatShortTime(hoveredLog.checkedAt) }} · {{ hoveredLog.status }}
              <template v-if="hoveredLog.latencyMs !== null"> · {{ hoveredLog.latencyMs }} ms</template>
            </span>
          </div>
          <div v-if="logs.length === 0" class="rounded-lg border border-line bg-surface/40 py-6 text-center text-xs text-ash">
            {{ isLoading ? "Loading logs..." : "No check logs recorded in this window yet." }}
          </div>
          <div v-else class="flex h-6 items-stretch gap-0.5 overflow-hidden rounded-lg bg-surface/40 p-1">
            <div
              v-for="(log, idx) in logs"
              :key="log.id"
              class="min-w-[2px] flex-1 rounded-xs transition-opacity hover:opacity-80"
              :class="log.status === 'online' ? 'bg-success' : log.status === 'offline' ? 'bg-danger' : 'bg-ash'"
              :title="`${formatShortTime(log.checkedAt)} — ${log.status}`"
              @mouseenter="hoveredIndex = idx"
              @mouseleave="hoveredIndex = null"
            />
          </div>
        </div>

        <!-- Response Latency Chart -->
        <div v-if="logs.length >= 2">
          <div class="mb-1.5 flex items-center justify-between text-xs text-ash">
            <span>Panel Response Latency (ms)</span>
            <span v-if="summary?.minLatencyMs !== null && summary?.maxLatencyMs !== null">
              Min {{ summary?.minLatencyMs }} ms · Max {{ summary?.maxLatencyMs }} ms
            </span>
          </div>
          <div class="rounded-xl border border-line bg-surface/40 p-2">
            <svg viewBox="0 0 600 140" class="h-36 w-full overflow-visible" preserveAspectRatio="none">
              <defs>
                <linearGradient id="latencyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="currentColor" stop-opacity="0.28" />
                  <stop offset="100%" stop-color="currentColor" stop-opacity="0.02" />
                </linearGradient>
              </defs>
              <line x1="0" y1="35" x2="600" y2="35" stroke="currentColor" stroke-opacity="0.08" />
              <line x1="0" y1="70" x2="600" y2="70" stroke="currentColor" stroke-opacity="0.08" />
              <line x1="0" y1="105" x2="600" y2="105" stroke="currentColor" stroke-opacity="0.08" />
              <path :d="latencyChart.area" class="text-signal" fill="url(#latencyFill)" />
              <path :d="latencyChart.line" class="text-signal" fill="none" stroke="currentColor" stroke-width="2" />
            </svg>
          </div>
        </div>

        <!-- CPU & Memory Usage Chart -->
        <div v-if="hasResourceMetrics && logs.length >= 2">
          <div class="mb-1.5 flex items-center justify-between text-xs text-ash">
            <span>Resource Usage (%)</span>
            <div class="flex items-center gap-3">
              <span v-if="hasCpuMetrics" class="inline-flex items-center gap-1">
                <span class="size-2 rounded-full bg-signal" /> CPU
              </span>
              <span v-if="hasMemoryMetrics" class="inline-flex items-center gap-1">
                <span class="size-2 rounded-full bg-success" /> Memory
              </span>
            </div>
          </div>
          <div class="rounded-xl border border-line bg-surface/40 p-2">
            <svg viewBox="0 0 600 120" class="h-32 w-full overflow-visible" preserveAspectRatio="none">
              <line x1="0" y1="30" x2="600" y2="30" stroke="currentColor" stroke-opacity="0.08" />
              <line x1="0" y1="60" x2="600" y2="60" stroke="currentColor" stroke-opacity="0.08" />
              <line x1="0" y1="90" x2="600" y2="90" stroke="currentColor" stroke-opacity="0.08" />
              <path v-if="cpuLine" :d="cpuLine" class="text-signal" fill="none" stroke="currentColor" stroke-width="2" />
              <path v-if="memoryLine" :d="memoryLine" class="text-success" fill="none" stroke="currentColor" stroke-width="2" />
            </svg>
          </div>
        </div>
      </div>
    </Panel>

    <!-- Recent Check Logs -->
    <Panel title="Recent Check Logs (Retained 30 Days)">
      <p v-if="recentLogs.length === 0" class="px-4 py-6 text-center text-sm text-ash">
        No check logs recorded yet.
      </p>
      <div v-else class="max-h-72 divide-y divide-line overflow-y-auto">
        <div v-for="log in recentLogs" :key="log.id" class="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
          <div class="flex min-w-0 items-center gap-2.5">
            <span
              class="size-2 shrink-0 rounded-full"
              :class="log.status === 'online' ? 'bg-success' : log.status === 'offline' ? 'bg-danger' : 'bg-ash'"
            />
            <span class="font-medium text-paper">{{ log.powerState }}</span>
            <span v-if="log.error" class="truncate text-danger">{{ log.error }}</span>
          </div>
          <div class="flex shrink-0 items-center gap-3 text-ash">
            <span v-if="log.cpuPct !== null">CPU {{ log.cpuPct }}%</span>
            <span v-if="log.memoryUsedMb !== null">RAM {{ Math.round(log.memoryUsedMb) }} MB</span>
            <span v-if="log.latencyMs !== null" class="font-mono">{{ log.latencyMs }} ms</span>
            <span>{{ formatShortTime(log.checkedAt) }}</span>
          </div>
        </div>
      </div>
    </Panel>
  </div>
</template>
