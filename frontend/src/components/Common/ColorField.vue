<script setup lang="ts">
import { Check } from "@lucide/vue";
import { computed, useId } from "vue";

import { COLORS } from "@/core/utils/color.util";

const color = defineModel<string>({ required: true });
const name = useId();

/** Includes the current colour when it is not one of the usual ones. */
const colors = computed(() =>
  COLORS.some(({ value }) => value === color.value) ? COLORS : [...COLORS, { value: color.value, name: "Current" }],
);
</script>

<template>
  <fieldset>
    <legend class="mb-2 text-sm font-medium">Colour</legend>
    <div class="flex flex-wrap gap-2">
      <label
        v-for="option in colors"
        :key="option.value"
        class="relative flex size-11 cursor-pointer items-center justify-center rounded-full border-2 border-transparent has-checked:border-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal"
      >
        <input v-model="color" type="radio" :name="name" :value="option.value" class="sr-only" />
        <span class="sr-only">{{ option.name }}</span>
        <span
          class="flex size-8 items-center justify-center rounded-full text-ink"
          :style="{ backgroundColor: option.value }"
        >
          <Check v-if="color === option.value" :size="16" />
        </span>
      </label>
    </div>
  </fieldset>
</template>
