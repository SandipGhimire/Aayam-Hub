<script setup lang="ts">
import { ref } from "vue";

import BiometricOffer from "@/components/Auth/BiometricOffer.vue";
import AppFooter from "./components/AppFooter.vue";
import NavigationBar from "./components/NavigationBar.vue";
import Sidebar from "./components/Sidebar.vue";
import TopBar from "./components/TopBar.vue";

const isMenuOpen = ref(false);
</script>

<!-- From the `lg` width up the sidebar is always visible. Below it: a drawer, and a bar at the bottom. -->
<template>
  <div class="flex min-h-dvh">
    <Sidebar v-model="isMenuOpen" />
    <div class="flex min-w-0 flex-1 flex-col">
      <TopBar @open-menu="isMenuOpen = true" />
      <main class="mx-auto w-full max-w-4xl flex-1 px-4 py-6 lg:px-8 lg:py-10">
        <RouterView />
      </main>
      <AppFooter class="hidden lg:flex" />
      <NavigationBar class="lg:hidden" />
    </div>
    <BiometricOffer />
  </div>
</template>
