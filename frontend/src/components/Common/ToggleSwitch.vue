<script setup lang="ts">
defineProps<{ label: string; checked: boolean; disabled?: boolean }>();
defineEmits<{ toggle: [] }>();
</script>

<!-- Shows `checked` and only asks for a change, because the parent may have to confirm it first. -->
<template>
  <button
    type="button"
    role="switch"
    :aria-checked="checked"
    :aria-label="label"
    :disabled="disabled"
    class="relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40"
    :class="checked ? 'bg-signal' : 'bg-line'"
    @click="$emit('toggle')"
  >
    <span
      class="absolute top-1 left-1 size-5 rounded-full transition-transform"
      :class="checked ? 'translate-x-5 bg-ink' : 'bg-ash'"
    />
  </button>
</template>
