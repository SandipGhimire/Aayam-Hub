<script setup lang="ts">
import { ref, useTemplateRef } from "vue";

import BiometricOffer from "@/components/Auth/BiometricOffer.vue";
import ConfirmDialog from "@/components/Common/ConfirmDialog.vue";
import PullToRefresh from "@/components/Common/PullToRefresh.vue";
import Toast from "@/components/Common/Toast.vue";
import AppFooter from "./components/AppFooter.vue";
import NavigationBar from "./components/NavigationBar.vue";
import Sidebar from "./components/Sidebar.vue";
import TopBar from "./components/TopBar.vue";
import { usePageScroll } from "./usePageScroll";

const isMenuOpen = ref(false);
const scroller = useTemplateRef("scroller");
usePageScroll(scroller);
</script>

<!--
  From the `lg` width up the sidebar is always visible. Below it: a drawer, and a bar at the bottom. Only the part
  between the bars scrolls. If the whole page did, the bars would move along when it stretches at its end or when a
  browser hides its address bar.
-->
<template>
  <div class="flex h-dvh overflow-hidden">
    <Sidebar v-model="isMenuOpen" />
    <div class="flex min-w-0 flex-1 flex-col">
      <TopBar @open-menu="isMenuOpen = true" />
      <PullToRefresh :scroller="scroller" class="min-h-0 flex-1">
        <div
          ref="scroller"
          tabindex="-1"
          class="flex h-full flex-col overflow-x-hidden overflow-y-auto overscroll-none outline-none"
        >
          <main
            class="mx-auto w-full flex-1 px-4 py-6 lg:px-8"
            :class="$route.meta.isWide ? 'max-w-7xl' : 'max-w-4xl lg:py-10'"
          >
            <RouterView />
          </main>
          <AppFooter class="hidden lg:flex" />
        </div>
      </PullToRefresh>
      <NavigationBar class="lg:hidden" />
    </div>
    <BiometricOffer />
    <ConfirmDialog />
    <Toast />
  </div>
</template>
