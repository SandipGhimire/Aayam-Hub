<script setup lang="ts">
import { isNativeBridgeAvailable } from "@wefterjs/core";
import { ref } from "vue";

import SplashScreen from "@/components/Common/SplashScreen.vue";
import LockScreen from "@/components/Lock/LockScreen.vue";
import { useAuthStore } from "@/stores/Auth/auth.store";

const auth = useAuthStore();
// On mobile, Wefter's native splash web view already plays the 3s intro before dismissing.
const showSplash = ref(!isNativeBridgeAvailable());
</script>

<!-- The lock covers the page instead of being a route, so unlocking returns to where the user was. -->
<template>
  <Loader />
  <div :inert="auth.isLocked || showSplash">
    <RouterView />
  </div>
  <LockScreen v-if="auth.isLocked" />
  <SplashScreen v-if="showSplash" @done="showSplash = false" />
</template>
