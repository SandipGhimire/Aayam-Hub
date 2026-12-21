<script setup lang="ts">
import { reactive, ref } from "vue";

import { ALGORITHMS, DIGITS, OtpInputError, readOtpDetails } from "@/core/lib/otp";
import type { FieldErrors } from "@/core/types/app/api.type";
import type { Algorithm, Digits, OtpDetails } from "@/core/types/authenticator/authenticator.type";

defineProps<{ isBusy: boolean }>();
const emit = defineEmits<{ submit: [details: OtpDetails] }>();

const algorithms = ALGORITHMS.map((value) => ({ value, label: value }));
const digits = DIGITS.map((value) => ({ value, label: `${value} digits` }));

const form = reactive({
  name: "",
  username: "",
  secret: "",
  algorithm: "SHA1" as Algorithm,
  digits: 6 as Digits,
  period: "30",
});
const errors = ref<FieldErrors>({});

function submit(): void {
  errors.value = {};
  try {
    emit("submit", readOtpDetails({ ...form, period: Number(form.period) }));
  } catch (error) {
    if (!(error instanceof OtpInputError)) throw error;
    errors.value = error.errors;
  }
}
</script>

<template>
  <form class="space-y-4" novalidate @submit.prevent="submit">
    <FormField
      v-model="form.name"
      label="Name"
      placeholder="GitHub"
      autocomplete="off"
      :error="errors.name?.[0]"
    />
    <FormField
      v-model="form.username"
      label="Username (optional)"
      autocomplete="off"
      autocapitalize="none"
      spellcheck="false"
      :error="errors.username?.[0]"
    />
    <FormField
      v-model="form.secret"
      label="Secret key"
      type="password"
      autocomplete="off"
      autocapitalize="characters"
      spellcheck="false"
      :error="errors.secret?.[0]"
    />
    <details class="group">
      <summary class="flex min-h-11 cursor-pointer items-center text-sm font-medium text-ash hover:text-paper">
        Advanced
      </summary>
      <div class="space-y-4 pt-2">
        <p class="text-sm text-ash">Change these only if the service tells you to.</p>
        <SelectField v-model="form.algorithm" label="Algorithm" :options="algorithms" />
        <SelectField v-model="form.digits" label="Code length" :options="digits" />
        <FormField
          v-model="form.period"
          label="Seconds each code is valid"
          inputmode="numeric"
          autocomplete="off"
          :error="errors.period?.[0]"
        />
      </div>
    </details>
    <AppButton type="submit" class="w-full" :loading="isBusy">Add account</AppButton>
  </form>
</template>
