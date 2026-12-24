<script setup lang="ts" generic="T extends string">
import { useId } from "vue";

/** A few choices side by side, of which one is always chosen. */
defineProps<{
  label: string;
  options: readonly { value: T; label: string }[];
  /** Keeps the label for screen readers only. */
  isLabelHidden?: boolean;
  disabled?: boolean;
}>();
const value = defineModel<T>({ required: true });
const name = useId();
</script>

<template>
  <fieldset :disabled="disabled" class="min-w-0 disabled:opacity-60">
    <legend class="text-sm font-medium" :class="isLabelHidden ? 'sr-only' : 'mb-1.5'">{{ label }}</legend>
    <div class="flex gap-1 rounded-lg border border-line bg-surface p-1">
      <label
        v-for="option in options"
        :key="option.value"
        class="relative flex min-h-10 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-md px-1 text-center text-sm font-medium text-ash transition-colors hover:text-paper has-checked:bg-line has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-signal"
      >
        <input v-model="value" type="radio" :name="name" :value="option.value" class="sr-only" />
        <span class="truncate">{{ option.label }}</span>
      </label>
    </div>
  </fieldset>
</template>
