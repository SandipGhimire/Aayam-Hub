<script setup lang="ts">
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";

import type { LogRange, ServerLogSummary, ServerMetricLog } from "@/core/types/servers/server.type";

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer]);

const props = defineProps<{
  logs: ServerMetricLog[];
  recentLogs: ServerMetricLog[];
  summary: ServerLogSummary | null;
  range: LogRange;
  memoryTotalMb?: number | null;
  bandwidthLimitGb?: number | null;
  trafficRxBytes?: number | null;
  trafficTxBytes?: number | null;
  isLoading?: boolean;
}>();

const emit = defineEmits<{ "update:range": [range: LogRange] }>();

const ranges: Array<{ id: LogRange; label: string }> = [
  { id: "24h", label: "24h" },
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
];

const hoveredIndex = ref<number | null>(null);
const trafficEl = ref<HTMLElement | null>(null);
const cpuEl = ref<HTMLElement | null>(null);

let trafficChart: echarts.ECharts | null = null;
let cpuChart: echarts.ECharts | null = null;
let resizeObserver: ResizeObserver | null = null;

const trafficLogs = computed(() =>
  props.logs.filter((item): item is ServerMetricLog & { bandwidthUsedGb: number } => item.bandwidthUsedGb !== null),
);

const latestTrafficGb = computed(() => {
  const last = trafficLogs.value[trafficLogs.value.length - 1];
  if (last) return last.bandwidthUsedGb;
  if (props.trafficRxBytes != null || props.trafficTxBytes != null) {
    const total = (props.trafficRxBytes ?? 0) + (props.trafficTxBytes ?? 0);
    return Math.round((total / 1024 ** 3) * 1000) / 1000;
  }
  return null;
});

const quotaPct = computed(() => {
  if (!props.bandwidthLimitGb || latestTrafficGb.value === null) return null;
  return Math.min(100, Math.round((latestTrafficGb.value / props.bandwidthLimitGb) * 1000) / 10);
});

const cpuLogs = computed(() =>
  props.logs.filter((item): item is ServerMetricLog & { cpuPct: number } => item.cpuPct !== null),
);

const hoveredLog = computed(() => (hoveredIndex.value !== null ? props.logs[hoveredIndex.value] ?? null : null));

function formatAxisTime(ms: number): string {
  const d = new Date(ms);
  if (props.range === "24h") {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function formatShortTime(ms: number): string {
  return new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatGb(gb: number | null | undefined): string {
  if (gb === null || gb === undefined) return "—";
  return `${gb.toFixed(gb >= 10 ? 2 : 3)} GB`;
}

function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined) return "—";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function renderTrafficChart(): void {
  if (!trafficEl.value) return;
  if (trafficLogs.value.length === 0) {
    trafficChart?.dispose();
    trafficChart = null;
    return;
  }
  if (!trafficChart) {
    trafficChart = echarts.init(trafficEl.value);
  }

  const items = trafficLogs.value;
  const labels = items.map((item) => formatAxisTime(item.checkedAt));
  const fullTimes = items.map((item) => formatShortTime(item.checkedAt));
  const totals = items.map((item) => item.bandwidthUsedGb);
  const deltasMb = items.map((item, idx) => {
    if (idx === 0) return 0;
    const diff = item.bandwidthUsedGb - items[idx - 1].bandwidthUsedGb;
    return diff > 0 ? Math.round(diff * 1024 * 10) / 10 : 0;
  });

  trafficChart.setOption({
    animationDuration: 300,
    grid: { top: 24, right: 16, bottom: 28, left: 48, containLabel: false },
    tooltip: {
      trigger: "axis",
      confine: true,
      backgroundColor: "#141923",
      borderColor: "#263042",
      textStyle: { color: "#eef2f7", fontSize: 12 },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex ?? 0;
        const delta = deltasMb[idx] ?? 0;
        const deltaLine = idx > 0 ? `<br/>Interval: <b>+${delta} MB</b>` : "";
        return `<div style="line-height:1.5">
          <div style="color:#94a3b8;margin-bottom:2px">${fullTimes[idx] ?? ""}</div>
          Total Used: <b>${formatGb(totals[idx])}</b>${deltaLine}
        </div>`;
      },
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: labels,
      axisLine: { lineStyle: { color: "#263042" } },
      axisLabel: { color: "#8a96a8", fontSize: 11, hideOverlap: true },
    },
    yAxis: {
      type: "value",
      scale: true,
      splitLine: { lineStyle: { color: "rgba(148,163,184,0.12)" } },
      axisLabel: {
        color: "#8a96a8",
        fontSize: 11,
        formatter: (v: number) => `${v.toFixed(v >= 10 ? 1 : 2)}G`,
      },
    },
    series: [
      {
        name: "Total Consumption",
        type: "line",
        smooth: 0.25,
        showSymbol: items.length <= 20,
        symbolSize: 6,
        lineStyle: { width: 2.5, color: "#7ec1f0" },
        itemStyle: { color: "#7ec1f0" },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(126, 193, 240, 0.35)" },
            { offset: 1, color: "rgba(126, 193, 240, 0.02)" },
          ]),
        },
        data: totals,
      },
    ],
  });
}

function renderCpuChart(): void {
  if (!cpuEl.value) return;
  if (cpuLogs.value.length === 0) {
    cpuChart?.dispose();
    cpuChart = null;
    return;
  }
  if (!cpuChart) {
    cpuChart = echarts.init(cpuEl.value);
  }

  const items = cpuLogs.value;
  const labels = items.map((item) => formatAxisTime(item.checkedAt));
  const fullTimes = items.map((item) => formatShortTime(item.checkedAt));
  const values = items.map((item) => item.cpuPct);

  cpuChart.setOption({
    animationDuration: 300,
    grid: { top: 20, right: 16, bottom: 28, left: 42, containLabel: false },
    tooltip: {
      trigger: "axis",
      confine: true,
      backgroundColor: "#141923",
      borderColor: "#263042",
      textStyle: { color: "#eef2f7", fontSize: 12 },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [];
        const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex ?? 0;
        return `<div style="line-height:1.5">
          <div style="color:#94a3b8;margin-bottom:2px">${fullTimes[idx] ?? ""}</div>
          CPU Load: <b>${values[idx] ?? 0}%</b>
        </div>`;
      },
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: labels,
      axisLine: { lineStyle: { color: "#263042" } },
      axisLabel: { color: "#8a96a8", fontSize: 11, hideOverlap: true },
    },
    yAxis: {
      type: "value",
      min: 0,
      max: (val: { max: number }) => Math.max(10, Math.ceil(val.max * 1.25)),
      splitLine: { lineStyle: { color: "rgba(148,163,184,0.12)" } },
      axisLabel: { color: "#8a96a8", fontSize: 11, formatter: "{value}%" },
    },
    series: [
      {
        name: "CPU %",
        type: "line",
        smooth: 0.25,
        showSymbol: items.length <= 20,
        symbolSize: 6,
        lineStyle: { width: 2.5, color: "#52d193" },
        itemStyle: { color: "#52d193" },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(82, 209, 147, 0.32)" },
            { offset: 1, color: "rgba(82, 209, 147, 0.02)" },
          ]),
        },
        data: values,
      },
    ],
  });
}

async function syncCharts(): Promise<void> {
  await nextTick();
  renderTrafficChart();
  renderCpuChart();
}

onMounted(() => {
  void syncCharts();
  resizeObserver = new ResizeObserver(() => {
    trafficChart?.resize();
    cpuChart?.resize();
  });
  if (trafficEl.value) resizeObserver.observe(trafficEl.value);
  if (cpuEl.value) resizeObserver.observe(cpuEl.value);
});

watch(
  () => [props.logs, props.range],
  () => {
    void syncCharts();
  },
  { deep: false },
);

onUnmounted(() => {
  resizeObserver?.disconnect();
  trafficChart?.dispose();
  cpuChart?.dispose();
});
</script>

<template>
  <div class="space-y-4">
    <!-- Telemetry & Charts -->
    <Panel title="Telemetry & 30-Day History">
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
        <!-- KPI Summary Strip -->
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="rounded-xl border border-line bg-surface/60 p-3.5">
            <p class="text-xs text-ash">Uptime ({{ range }})</p>
            <p class="mt-1 text-xl font-semibold text-paper">
              {{ summary?.uptimePct !== null && summary?.uptimePct !== undefined ? `${summary.uptimePct}%` : "—" }}
            </p>
          </div>
          <div class="rounded-xl border border-line bg-surface/60 p-3.5">
            <p class="text-xs text-ash">Total Traffic</p>
            <p class="mt-1 text-xl font-semibold text-paper">{{ formatGb(latestTrafficGb) }}</p>
            <div v-if="bandwidthLimitGb && quotaPct !== null" class="mt-1.5 space-y-1">
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-panel">
                <div class="h-full rounded-full bg-signal transition-all" :style="{ width: `${quotaPct}%` }" />
              </div>
              <p class="text-[11px] text-ash">{{ quotaPct }}% of {{ bandwidthLimitGb }} GB</p>
            </div>
          </div>
          <div class="rounded-xl border border-line bg-surface/60 p-3.5">
            <p class="text-xs text-ash">Checks / Down</p>
            <p class="mt-1 text-xl font-semibold text-paper">
              {{ summary?.totalChecks ?? 0 }}
              <span class="text-sm font-normal" :class="(summary?.downChecks ?? 0) > 0 ? 'text-danger' : 'text-ash'">
                / {{ summary?.downChecks ?? 0 }}
              </span>
            </p>
          </div>
          <div class="rounded-xl border border-line bg-surface/60 p-3.5">
            <p class="text-xs text-ash">Avg CPU</p>
            <p class="mt-1 text-xl font-semibold text-paper">
              {{ summary?.avgCpuPct !== null && summary?.avgCpuPct !== undefined ? `${summary.avgCpuPct}%` : "—" }}
            </p>
          </div>
        </div>

        <!-- Status Timeline -->
        <div>
          <div class="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ash">
            <span>Status Timeline (5-min checks)</span>
            <span v-if="hoveredLog" class="font-medium text-paper">
              {{ formatShortTime(hoveredLog.checkedAt) }} · {{ hoveredLog.powerState }}
              <template v-if="hoveredLog.cpuPct !== null"> · {{ hoveredLog.cpuPct }}% CPU</template>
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
              :title="`${formatShortTime(log.checkedAt)} — ${log.powerState}`"
              @mouseenter="hoveredIndex = idx"
              @mouseleave="hoveredIndex = null"
            />
          </div>
        </div>

        <!-- Network Traffic ECharts -->
        <div class="rounded-xl border border-line bg-surface/40 p-3.5">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-medium text-paper">Network Traffic Consumption</h3>
            <span class="font-mono text-xs text-ash">
              <template v-if="trafficRxBytes != null || trafficTxBytes != null">
                RX {{ formatBytes(trafficRxBytes) }} · TX {{ formatBytes(trafficTxBytes) }} · Total {{ formatGb(latestTrafficGb) }}
              </template>
            </span>
          </div>
          <div v-show="trafficLogs.length > 0" ref="trafficEl" class="h-52 w-full sm:h-56" />
          <p v-if="trafficLogs.length === 0" class="py-10 text-center text-xs text-ash">
            Waiting for traffic samples from the next 5-minute check or manual refresh.
          </p>
        </div>

        <!-- CPU Usage ECharts -->
        <div class="rounded-xl border border-line bg-surface/40 p-3.5">
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-medium text-paper">CPU Load (%)</h3>
            <span v-if="summary?.avgCpuPct !== null && summary?.avgCpuPct !== undefined" class="text-xs text-ash">
              Avg {{ summary.avgCpuPct }}%
            </span>
          </div>
          <div v-show="cpuLogs.length > 0" ref="cpuEl" class="h-44 w-full sm:h-48" />
          <p v-if="cpuLogs.length === 0" class="py-10 text-center text-xs text-ash">
            No CPU samples recorded in this window yet.
          </p>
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
            <span v-if="log.bandwidthUsedGb !== null" class="font-mono">{{ formatGb(log.bandwidthUsedGb) }}</span>
            <span>{{ formatShortTime(log.checkedAt) }}</span>
          </div>
        </div>
      </div>
    </Panel>
  </div>
</template>
