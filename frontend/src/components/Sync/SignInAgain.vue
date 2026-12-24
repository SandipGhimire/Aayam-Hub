<script setup lang="ts">
import { watch } from "vue";

import LoginForm from "@/components/Auth/LoginForm.vue";
import { useAuthStore } from "@/stores/Auth/auth.store";

const isOpen = defineModel<boolean>({ required: true });
const auth = useAuthStore();

watch(
  () => auth.needsSignIn,
  (needsSignIn) => {
    if (!needsSignIn) isOpen.value = false;
  },
);
</script>

<template>
  <Modal v-model="isOpen" title="Sign in again">
    <p class="mt-2 text-sm leading-relaxed text-ash">
      The server ended your session. What is saved on this phone still works. Sign in to sync again.
    </p>
    <LoginForm class="mt-5" :username="auth.user?.username" />
  </Modal>
</template>
