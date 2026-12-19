<script setup lang="ts">
import { ref } from "vue";

import BiometricOffer from "@/components/Auth/BiometricOffer.vue";
import ConfirmDialog from "@/components/Common/ConfirmDialog.vue";
import PullToRefresh from "@/components/Common/PullToRefresh.vue";
import Toast from "@/components/Common/Toast.vue";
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
      <PullToRefresh class="flex-1">
        <main class="mx-auto w-full max-w-4xl px-4 py-6 lg:px-8 lg:py-10">
          <RouterView />
        </main>
      </PullToRefresh>
      <AppFooter class="hidden lg:flex" />
      <NavigationBar class="lg:hidden" />
    </div>
    <BiometricOffer />
    <ConfirmDialog />
    <Toast />
  </div>
</template>
