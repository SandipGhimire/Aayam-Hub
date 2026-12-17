<script setup lang="ts">
import { Eye, EyeOff } from "@lucide/vue";
import { computed, ref, useId } from "vue";

/** Other attributes, such as `autocomplete`, go to the input. */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<{ label: string; type?: string; error?: string }>(), { type: "text" });
const value = defineModel<string>({ required: true });

const id = useId();
const isRevealed = ref(false);
const isPassword = computed(() => props.type === "password");
</script>

<template>
  <div>
    <label :for="id" class="mb-1.5 block text-sm font-medium">{{ label }}</label>
    <div class="relative">
      <input
        :id="id"
        v-model="value"
        v-bind="$attrs"
        :type="isRevealed ? 'text' : type"
        class="input"
        :class="{ 'pr-12': isPassword }"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? `${id}-error` : undefined"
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
  </div>
</template>
