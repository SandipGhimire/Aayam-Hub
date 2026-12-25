<script setup lang="ts">
import LoginForm from "@/components/Auth/LoginForm.vue";
import { APP_CONFIG } from "@/core/app/config";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
</script>

<template>
  <AppLogo :size="64" />
  <h1 class="mt-6 text-2xl font-semibold">Sign in to {{ APP_CONFIG.name }}</h1>
  <p v-if="auth.notice" role="status" class="mt-2 text-sm text-ash">{{ auth.notice }}</p>
  <LoginForm class="mt-8" />
</template>
