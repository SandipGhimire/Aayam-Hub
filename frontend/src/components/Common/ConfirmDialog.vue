<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";

import { useConfirmStore, type ConfirmQuestion } from "@/stores/App/confirm.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
const confirm = useConfirmStore();

const isOpen = computed({
  get: () => confirm.question !== null,
  set: () => confirm.answer(false),
});

/** Kept while the dialog fades out. */
const shown = shallowRef<ConfirmQuestion | null>(null);
watch(
  () => confirm.question,
  (question) => (shown.value = question ?? shown.value),
);

// A question must not still be waiting for whoever unlocks the app later.
watch(
  () => auth.isLocked,
  () => confirm.answer(false),
);
</script>

<template>
  <Modal v-model="isOpen" :title="shown?.title ?? ''">
    <p class="mt-2 text-sm leading-relaxed text-ash">{{ shown?.text }}</p>
    <div class="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
      <AppButton variant="danger" @click="confirm.answer(true)">{{ shown?.action }}</AppButton>
      <AppButton variant="ghost" @click="confirm.answer(false)">Cancel</AppButton>
    </div>
  </Modal>
</template>
