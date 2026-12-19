<script setup lang="ts" generic="T extends string | number">
import { ChevronDown } from "@lucide/vue";
import { useId } from "vue";

defineProps<{ label: string; options: readonly { value: T; label: string }[]; error?: string }>();
const value = defineModel<T>({ required: true });

const id = useId();
</script>

<template>
  <div>
    <label :for="id" class="mb-1.5 block text-sm font-medium">{{ label }}</label>
    <div class="relative">
      <select
        :id="id"
        v-model="value"
        class="input appearance-none truncate pr-11"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? `${id}-error` : undefined"
      >
        <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
      <ChevronDown
        aria-hidden="true"
        :size="18"
        class="pointer-events-none absolute inset-y-0 right-3.5 my-auto text-ash"
      />
    </div>
    <p v-if="error" :id="`${id}-error`" class="mt-1.5 text-sm text-danger">{{ error }}</p>
  </div>
</template>
