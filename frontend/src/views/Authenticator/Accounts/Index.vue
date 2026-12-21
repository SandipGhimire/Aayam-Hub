<script setup lang="ts">
import { KeyRound, Plus, Search, SearchX } from "@lucide/vue";
import { computed, ref, shallowRef } from "vue";

import AccountAdd from "@/components/Authenticator/Accounts/AccountAdd.vue";
import AccountEdit from "@/components/Authenticator/Accounts/AccountEdit.vue";
import AccountItem from "@/components/Authenticator/Accounts/AccountItem.vue";
import LoadState from "@/components/Authenticator/LoadState.vue";
import SyncBadge from "@/components/Authenticator/SyncBadge.vue";
import WorkspaceSwitcher from "@/components/Authenticator/Workspaces/WorkspaceSwitcher.vue";
import type { Account } from "@/core/types/authenticator/authenticator.type";
import { useRefresh } from "@/stores/App/refresh.store";
import { useAuthenticatorStore } from "@/stores/Authenticator/authenticator.store";
import { useSyncStore } from "@/stores/Authenticator/sync.store";

const store = useAuthenticatorStore();
useRefresh(useSyncStore().refresh);

const search = ref("");
const isAdding = ref(false);
const isEditing = ref(false);
const edited = shallowRef<Account | null>(null);

const found = computed(() => {
  const text = search.value.trim().toLowerCase();
  if (!text) return store.accounts;
  return store.accounts.filter(({ name, username }) => `${name}\n${username}`.toLowerCase().includes(text));
});

function edit(account: Account): void {
  edited.value = account;
  isEditing.value = true;
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center gap-3">
      <WorkspaceSwitcher />
      <div class="ml-auto lg:order-1"><SyncBadge /></div>
      <label v-if="store.accounts.length > 0" class="relative w-full lg:w-auto lg:flex-1">
        <span class="sr-only">Search accounts</span>
        <Search :size="18" class="pointer-events-none absolute inset-y-0 left-3.5 my-auto text-ash" />
        <input v-model="search" type="search" placeholder="Search accounts" class="input h-11 py-0 pl-11" />
      </label>
      <AppButton v-if="store.isReady" class="max-lg:hidden lg:order-2" @click="isAdding = true">
        <Plus :size="18" />
        Add account
      </AppButton>
    </div>

    <!-- Everything that holds secrets is inside `isReady`, so locking the app removes it. -->
    <template v-if="store.isReady">
      <EmptyState
        v-if="store.accounts.length === 0"
        :icon="KeyRound"
        title="No accounts yet"
        text="Add the first account of this workspace, or bring them over from another app."
      >
        <div class="flex flex-col gap-2">
          <AppButton @click="isAdding = true">Add account</AppButton>
          <RouterLink
            :to="{ name: 'authenticator.transfer' }"
            class="flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold text-ash hover:bg-surface hover:text-paper"
          >
            Import accounts
          </RouterLink>
        </div>
      </EmptyState>
      <EmptyState v-else-if="found.length === 0" :icon="SearchX" title="Nothing found">
        <AppButton variant="secondary" @click="search = ''">Clear search</AppButton>
      </EmptyState>
      <ul v-else class="mt-5 grid gap-3 pb-18 md:grid-cols-2 lg:pb-0">
        <AccountItem v-for="account in found" :key="account.id" :account="account" @edit="edit(account)" />
      </ul>

      <button
        v-if="store.accounts.length > 0"
        type="button"
        aria-label="Add account"
        class="bottom-safe-20 fixed right-4 z-20 flex size-14 items-center justify-center rounded-2xl bg-signal text-ink shadow-lg shadow-black/40 transition-colors hover:bg-signal-strong lg:hidden"
        @click="isAdding = true"
      >
        <Plus :size="26" />
      </button>
      <AccountAdd v-model="isAdding" />
      <AccountEdit v-model="isEditing" :account="edited" />
    </template>
    <LoadState v-else />
  </div>
</template>
