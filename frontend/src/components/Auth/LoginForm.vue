<script setup lang="ts">
import { computed, ref } from "vue";

import TurnstileWidget from "@/components/Auth/TurnstileWidget.vue";
import type { FieldErrors } from "@/core/types/app/api.type";
import { errorMessage, fieldErrors } from "@/core/utils/error.util";
import { useLoaderStore } from "@/stores/App/loader.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

const props = defineProps<{ username?: string }>();

const auth = useAuthStore();
const loader = useLoaderStore();

const username = ref(props.username ?? "");
const password = ref("");
const turnstileToken = ref("");
const turnstileRef = ref<InstanceType<typeof TurnstileWidget> | null>(null);
const errors = ref<FieldErrors>({});
const message = ref("");

const hasTurnstile = Boolean((import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "").trim());
const canSubmit = computed(() => !hasTurnstile || turnstileToken.value.length > 0);

async function submit(): Promise<void> {
  if (loader.isLoading("login")) return;
  errors.value = {};
  message.value = "";
  if (hasTurnstile && !turnstileToken.value) {
    message.value = "Please complete the verification challenge.";
    return;
  }

  loader.start("login");
  try {
    await auth.login({
      username: username.value,
      password: password.value,
      ...(turnstileToken.value ? { turnstileToken: turnstileToken.value } : {}),
    });
  } catch (error) {
    errors.value = fieldErrors(error);
    if (Object.keys(errors.value).length === 0) message.value = errorMessage(error);
    turnstileRef.value?.reset();
  } finally {
    loader.stop("login");
  }
}
</script>

<template>
  <form class="space-y-4 text-left" novalidate @submit.prevent="submit">
    <FormField
      v-model="username"
      label="Username"
      autocomplete="username"
      autocapitalize="none"
      spellcheck="false"
      :error="errors.username?.[0]"
    />
    <FormField
      v-model="password"
      label="Password"
      type="password"
      autocomplete="current-password"
      :error="errors.password?.[0]"
    />
    <TurnstileWidget ref="turnstileRef" v-model="turnstileToken" />
    <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
    <AppButton type="submit" class="w-full" :disabled="!canSubmit" :loading="loader.isLoading('login')">
      Sign in
    </AppButton>
  </form>
</template>
