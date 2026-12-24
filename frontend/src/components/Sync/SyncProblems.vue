<script setup lang="ts">
import { watch } from "vue";

export interface Problem {
  id: string;
  title: string;
  error?: string;
}

const props = defineProps<{ problems: Problem[] }>();
defineEmits<{ retry: [id: string]; discard: [id: string] }>();
const isOpen = defineModel<boolean>({ required: true });

watch(
  () => props.problems.length,
  (count) => {
    if (count === 0) isOpen.value = false;
  },
);
</script>

<!-- Changes the server refused. Everything else keeps syncing. -->
<template>
  <Modal v-model="isOpen" title="Not saved on the server">
    <p class="mt-2 text-sm leading-relaxed text-ash">
      The server refused these changes, so they are only on this device. Discarding one undoes it.
    </p>
    <ul class="mt-4 divide-y divide-line">
      <li v-for="problem in problems" :key="problem.id" class="py-4">
        <p class="font-medium break-words">{{ problem.title }}</p>
        <p class="mt-0.5 text-sm text-danger">{{ problem.error }}</p>
        <div class="mt-3 flex gap-2">
          <AppButton variant="secondary" @click="$emit('retry', problem.id)">Try again</AppButton>
          <AppButton variant="danger" @click="$emit('discard', problem.id)">Discard</AppButton>
        </div>
      </li>
    </ul>
  </Modal>
</template>
