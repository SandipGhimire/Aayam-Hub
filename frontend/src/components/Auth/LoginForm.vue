<script setup lang="ts">
import { ref } from "vue";

import type { FieldErrors } from "@/core/types/app/api.type";
import { errorMessage, fieldErrors } from "@/core/utils/error.util";
import { useLoaderStore } from "@/stores/App/loader.store";
import { useAuthStore } from "@/stores/Auth/auth.store";

const props = defineProps<{ username?: string }>();

const auth = useAuthStore();
const loader = useLoaderStore();

const username = ref(props.username ?? "");
const password = ref("");
const errors = ref<FieldErrors>({});
const message = ref("");

async function submit(): Promise<void> {
  if (loader.isLoading("login")) return;
  errors.value = {};
  message.value = "";
  loader.start("login");
  try {
    await auth.login({ username: username.value, password: password.value });
  } catch (error) {
    errors.value = fieldErrors(error);
    if (Object.keys(errors.value).length === 0) message.value = errorMessage(error);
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
    <p v-if="message" role="alert" class="text-sm text-danger">{{ message }}</p>
    <AppButton type="submit" class="w-full" :loading="loader.isLoading('login')">Sign in</AppButton>
  </form>
</template>
