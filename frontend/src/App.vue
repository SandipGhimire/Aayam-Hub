<script setup lang="ts">
import LockScreen from "@/components/Lock/LockScreen.vue";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
</script>

<!-- The lock covers the page instead of being a route, so unlocking returns to where the user was. -->
<template>
  <Loader />
  <div :inert="auth.isLocked">
    <RouterView />
  </div>
  <LockScreen v-if="auth.isLocked" />
</template>
