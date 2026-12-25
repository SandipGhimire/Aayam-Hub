<script setup lang="ts">
import { Plus } from "@lucide/vue";
import { nextTick, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";

import AmountsToggle from "@/components/Money/AmountsToggle.vue";
import LoadState from "@/components/Money/LoadState.vue";
import MoneyForms from "@/components/Money/MoneyForms.vue";
import MoneySync from "@/components/Money/MoneySync.vue";
import { moneyPages } from "@/core/app/navItems";
import { useRefresh } from "@/stores/App/refresh.store";
import { useMoneyStore } from "@/stores/Money/money.store";
import { useMoneyFormsStore } from "@/stores/Money/moneyForms.store";
import { useMoneySyncStore } from "@/stores/Money/moneySync.store";

const money = useMoneyStore();
const forms = useMoneyFormsStore();
const sync = useMoneySyncStore();

const route = useRoute();
const tabs = useTemplateRef("tabs");

/** Phones don't have room for every tab, so the current one is moved into view. */
watch(
  () => [route.name, tabs.value],
  async () => {
    await nextTick();
    const current = tabs.value?.querySelector<HTMLElement>("[aria-current=page]");
    if (tabs.value && current) {
      const middle = current.offsetLeft - (tabs.value.clientWidth - current.offsetWidth) / 2;
      tabs.value.scrollTo({ left: middle, behavior: "smooth" });
    }
  },
);

useRefresh(sync.refresh);
// Something may have been added on another device.
void sync.sync();
</script>

<!-- Around every Money page: the tabs, the button to add something, and the sheets. -->
<template>
  <div class="pb-18 lg:pb-0">
    <div class="mb-5 flex items-center gap-1 lg:gap-2">
      <nav
        ref="tabs"
        aria-label="Money"
        class="relative -ml-4 flex min-w-0 flex-1 gap-1 overflow-x-auto mask-r-from-90% pr-6 pl-4 [scrollbar-width:none]"
      >
        <RouterLink
          v-for="page in moneyPages"
          :key="page.name"
          :to="{ name: page.name }"
          class="flex min-h-10 shrink-0 items-center rounded-lg px-3 text-sm font-medium text-ash transition-colors hover:text-paper lg:hidden"
          exact-active-class="bg-surface text-paper!"
        >
          {{ page.label }}
        </RouterLink>
      </nav>
      <!-- The overview has it next to the balance. -->
      <AmountsToggle v-if="money.isReady && route.name !== 'money'" />
      <MoneySync />
      <AppButton v-if="money.data.accounts.length > 0" class="max-lg:hidden" @click="forms.addTransaction()">
        <Plus :size="18" />
        Add transaction
      </AppButton>
    </div>

    <template v-if="money.isReady">
      <RouterView :key="String($route.params.id ?? '')" />
      <button
        v-if="money.data.accounts.length > 0"
        type="button"
        aria-label="Add transaction"
        class="bottom-safe-20 fixed right-4 z-20 flex size-14 items-center justify-center rounded-2xl bg-signal text-ink shadow-lg shadow-black/40 transition-colors hover:bg-signal-strong lg:hidden"
        @click="forms.addTransaction()"
      >
        <Plus :size="26" />
      </button>
      <MoneyForms />
    </template>
    <LoadState v-else />
  </div>
</template>
