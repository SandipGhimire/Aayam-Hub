<script setup lang="ts">
import { computed, ref } from "vue";

import {
  alertDateOf,
  CYCLE_UNITS,
  CYCLES,
  cycleText,
  readCycle,
  remindOptions,
  type Schedule,
} from "@/core/lib/subscriptions";
import type { FieldErrors } from "@/core/types/app/api.type";
import { formatDate } from "@/core/utils/date.util";

/** How often, the next date and the reminder. */
defineProps<{ dateLabel: string; errors: FieldErrors }>();
const schedule = defineModel<Schedule>({ required: true });

const CUSTOM = "custom";
const OWN_DATE = -1;

const cycles = [
  ...CYCLES.map((cycle) => ({ value: `${cycle.cycleCount} ${cycle.cycleUnit}`, label: cycleText(cycle) })),
  { value: CUSTOM, label: "Custom" },
];
/** Keeps the fields open while what is typed happens to be a usual one. */
const isCustom = ref(false);
const cycle = computed({
  get: () => {
    const value = `${readCycle(schedule.value)?.cycleCount} ${schedule.value.cycleUnit}`;
    return !isCustom.value && cycles.some((item) => item.value === value) ? value : CUSTOM;
  },
  set: (value) => {
    isCustom.value = value === CUSTOM;
    const chosen = CYCLES.find(({ cycleCount, cycleUnit }) => `${cycleCount} ${cycleUnit}` === value);
    if (chosen) Object.assign(schedule.value, { ...chosen, cycleCount: String(chosen.cycleCount) });
  },
});

const reminders = computed(() => [
  ...remindOptions(schedule.value.remindDays),
  { value: OWN_DATE, label: "Choose a date" },
]);
const reminder = computed({
  get: () => (schedule.value.ownAlertDate === null ? schedule.value.remindDays : OWN_DATE),
  set: (days) => {
    if (days === OWN_DATE) schedule.value.ownAlertDate = alertDateOf(schedule.value);
    else Object.assign(schedule.value, { remindDays: days, ownAlertDate: null });
  },
});
</script>

<template>
  <div class="space-y-5">
    <div class="space-y-3">
      <SelectField v-model="cycle" label="How often" :options="cycles" />
      <div v-if="cycle === CUSTOM" class="grid grid-cols-2 gap-3">
        <FormField
          v-model="schedule.cycleCount"
          label="Every"
          inputmode="numeric"
          autocomplete="off"
          :maxlength="3"
          :error="errors.cycleCount?.[0]"
        />
        <SelectField v-model="schedule.cycleUnit" label="Unit" :options="CYCLE_UNITS" />
      </div>
    </div>
    <DateField
      :model-value="schedule.renewDate"
      :label="dateLabel"
      @update:model-value="schedule.renewDate = $event ?? schedule.renewDate"
    />
    <div class="space-y-3">
      <div>
        <SelectField v-model="reminder" label="Remind me" :options="reminders" />
        <p v-if="reminder !== OWN_DATE" class="mt-1.5 text-sm text-ash">From {{ formatDate(alertDateOf(schedule)) }}</p>
      </div>
      <DateField
        v-if="reminder === OWN_DATE"
        :model-value="schedule.ownAlertDate"
        label="Reminder date"
        :max="schedule.renewDate"
        :error="errors.alertDate?.[0]"
        @update:model-value="schedule.ownAlertDate = $event ?? schedule.ownAlertDate"
      />
    </div>
  </div>
</template>
