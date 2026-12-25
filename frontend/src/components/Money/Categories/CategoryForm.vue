<script setup lang="ts">
import { reactive, ref, watch } from "vue";

import { CATEGORY_ICONS } from "@/core/app/moneyIcons";
import type { FieldErrors } from "@/core/types/app/api.type";
import type { CategoryKind, MoneyCategory } from "@/core/types/money/money.type";
import { DEFAULT_COLOR } from "@/core/utils/color.util";
import { errorMessage } from "@/core/utils/error.util";
import { useMoneyStore } from "@/stores/Money/money.store";

/** Adds a category of a kind when none is given. */
const props = defineProps<{ category: MoneyCategory | null; kind: CategoryKind }>();
const isOpen = defineModel<boolean>({ required: true });

const money = useMoneyStore();
const form = reactive({ name: "", icon: "circle-ellipsis", color: DEFAULT_COLOR });
const errors = ref<FieldErrors>({});
const message = ref("");
const isBusy = ref(false);

watch(isOpen, (open) => {
  if (!open) return;
  form.name = props.category?.name ?? "";
  form.icon = props.category?.icon ?? "circle-ellipsis";
  form.color = props.category?.color ?? DEFAULT_COLOR;
  errors.value = {};
  message.value = "";
});

async function save(): Promise<void> {
  const input = { ...form, name: form.name.trim() };
  errors.value = input.name ? {} : { name: ["Enter a name."] };
  message.value = "";
  if (!input.name || isBusy.value) return;
  isBusy.value = true;
  try {
    if (props.category) await money.update("categories", props.category.id, input);
    else await money.add("categories", { ...input, kind: props.kind, archived: false });
    isOpen.value = false;
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <Modal v-model="isOpen" :title="category ? 'Edit category' : `Add ${kind} category`">
    <form class="mt-5 space-y-5" novalidate @submit.prevent="save">
      <FormField
        v-model="form.name"
        label="Name"
        placeholder="Coffee"
        autocomplete="off"
        :maxlength="100"
        :error="errors.name?.[0]"
      />
      <fieldset>
        <legend class="mb-2 text-sm font-medium">Icon</legend>
        <div class="grid grid-cols-6 gap-1 sm:grid-cols-8">
          <label
            v-for="(icon, name) in CATEGORY_ICONS"
            :key="name"
            class="relative flex h-11 cursor-pointer items-center justify-center rounded-lg text-ash transition-colors hover:bg-surface hover:text-paper has-checked:bg-surface has-checked:ring-1 has-checked:ring-signal has-focus-visible:outline-2 has-focus-visible:outline-signal"
            :style="form.icon === name ? { color: form.color } : undefined"
          >
            <input v-model="form.icon" type="radio" name="icon" :value="name" class="sr-only" />
            <span class="sr-only">{{ String(name).replaceAll("-", " ") }}</span>
            <component :is="icon" :size="20" />
          </label>
        </div>
      </fieldset>
      <ColorField v-model="form.color" />
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <div class="modal-actions">
        <AppButton type="submit" class="flex-1" :loading="isBusy">Save</AppButton>
      </div>
    </form>
  </Modal>
</template>
