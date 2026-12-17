<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "ghost" | "danger";
    type?: "button" | "submit";
    loading?: boolean;
    disabled?: boolean;
  }>(),
  { variant: "primary", type: "button" },
);

const variants = {
  primary: "bg-signal text-ink hover:bg-signal-strong",
  secondary: "border border-line bg-surface text-paper hover:border-ash/50",
  ghost: "text-ash hover:bg-surface hover:text-paper",
  danger: "border border-danger/40 text-danger hover:bg-danger/10",
};
</script>

<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading"
    class="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
    :class="variants[variant]"
  >
    <Spinner v-if="loading" :size="18" />
    <slot />
  </button>
</template>
