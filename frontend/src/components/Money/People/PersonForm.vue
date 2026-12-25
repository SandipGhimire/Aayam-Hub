<script setup lang="ts">
import { reactive, ref, watch } from "vue";

import type { FieldErrors } from "@/core/types/app/api.type";
import type { MoneyPerson } from "@/core/types/money/money.type";
import { amountToText, parseAmount } from "@/core/utils/amount.util";
import { today } from "@/core/utils/date.util";
import { errorMessage } from "@/core/utils/error.util";
import { useMoneyStore } from "@/stores/Money/money.store";

/** Adds a person or shop when none is given. */
const props = defineProps<{ person: MoneyPerson | null }>();
const isOpen = defineModel<boolean>({ required: true });
const emit = defineEmits<{ added: [id: string] }>();

const SIDES = [
  { value: "collect", label: "They owe me" },
  { value: "give", label: "I owe them" },
] as const;

const money = useMoneyStore();
const form = reactive({
  name: "",
  phone: "",
  note: "",
  opening: "",
  side: "collect" as "collect" | "give",
  openingDate: today(),
  dueDate: null as string | null,
});
const errors = ref<FieldErrors>({});
const message = ref("");
const isBusy = ref(false);

watch(isOpen, (open) => {
  if (!open) return;
  const { person } = props;
  Object.assign(form, {
    name: person?.name ?? "",
    phone: person?.phone ?? "",
    note: person?.note ?? "",
    opening: person?.openingBalance ? amountToText(Math.abs(person.openingBalance), "NPR") : "",
    side: (person?.openingBalance ?? 0) < 0 ? "give" : "collect",
    openingDate: person?.openingDate ?? today(),
    dueDate: person?.dueDate ?? null,
  });
  errors.value = {};
  message.value = "";
});

async function save(): Promise<void> {
  const name = form.name.trim();
  const opening = form.opening.trim() ? parseAmount(form.opening, "NPR") : 0;
  errors.value = {
    ...(!name && { name: ["Enter a name."] }),
    ...(opening === null && { opening: ["Enter whole rupees, such as 1200."] }),
  };
  if (!name || opening === null || isBusy.value) return;
  const input = {
    name,
    phone: form.phone.trim(),
    note: form.note.trim(),
    openingBalance: form.side === "give" ? -opening || 0 : opening,
    openingDate: form.openingDate,
    dueDate: form.dueDate,
    archived: props.person?.archived ?? false,
  };
  isBusy.value = true;
  try {
    if (props.person) await money.update("people", props.person.id, input);
    else emit("added", await money.add("people", input));
    isOpen.value = false;
  } catch (error) {
    message.value = errorMessage(error);
  } finally {
    isBusy.value = false;
  }
}
</script>

<template>
  <Modal v-model="isOpen" :title="person ? 'Edit person' : 'Add person'">
    <form class="mt-5 space-y-5" novalidate @submit.prevent="save">
      <FormField
        v-model="form.name"
        label="Name"
        placeholder="A person or a shop"
        autocomplete="off"
        :maxlength="100"
        :error="errors.name?.[0]"
      />
      <FormField v-model="form.phone" label="Phone (optional)" type="tel" autocomplete="off" :maxlength="30" />
      <DateField v-model="form.dueDate" label="Due date (optional)" optional />
      <div class="space-y-3">
        <FormField
          v-model="form.opening"
          label="Opening balance"
          prefix="Rs"
          placeholder="0"
          inputmode="numeric"
          autocomplete="off"
          hint="What was open before the first entry you add."
          :error="errors.opening?.[0]"
        />
        <SegmentedField v-if="form.opening.trim()" v-model="form.side" label="Who owes" is-label-hidden :options="SIDES" />
      </div>
      <FormField v-model="form.note" label="Note (optional)" autocomplete="off" :maxlength="500" />
      <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
      <div class="modal-actions">
        <AppButton type="submit" class="flex-1" :loading="isBusy">Save</AppButton>
      </div>
    </form>
  </Modal>
</template>
