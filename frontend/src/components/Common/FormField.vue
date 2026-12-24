<script setup lang="ts">
import { Eye, EyeOff } from "@lucide/vue";
import { computed, ref, useId } from "vue";

/** Other attributes, such as `autocomplete`, go to the input. */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{ label: string; type?: string; error?: string; hint?: string; prefix?: string }>(), { type: "text" });
const value = defineModel<string>({ required: true });

const id = useId();
const isRevealed = ref(false);
const isPassword = computed(() => props.type === "password");
</script>

<template>
  <div>
    <label :for="id" class="mb-1.5 block text-sm font-medium">{{ label }}</label>
    <div class="relative">
      <span
        v-if="prefix"
        aria-hidden="true"
        class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-ash"
      >
        {{ prefix }}
      </span>
      <input
        :id="id"
        v-model="value"
        v-bind="$attrs"
        :type="isRevealed ? 'text' : type"
        class="input"
        :class="{ 'pr-12': isPassword, 'pl-11': prefix }"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? `${id}-error` : hint ? `${id}-hint` : undefined"
      />
      <button
        v-if="isPassword"
        type="button"
        class="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-lg text-ash hover:text-paper"
        :aria-label="isRevealed ? 'Hide password' : 'Show password'"
        @click="isRevealed = !isRevealed"
      >
        <component :is="isRevealed ? EyeOff : Eye" :size="18" />
      </button>
    </div>
    <p v-if="error" :id="`${id}-error`" class="mt-1.5 text-sm text-danger">{{ error }}</p>
    <p v-else-if="hint" :id="`${id}-hint`" class="mt-1.5 text-sm text-ash">{{ hint }}</p>
  </div>
</template>
